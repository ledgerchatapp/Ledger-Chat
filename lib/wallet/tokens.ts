import { providerKey } from '@/lib/server/provider-keys';
import { alchemyClient } from './alchemy-client';
import { PriceService } from '../blockchain/PriceService';
/**
 * Token Discovery & Management
 * Auto-discover ERC20 tokens and fetch metadata
 */

export interface Token {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  balance?: string;
  balanceFormatted?: string;
  priceUSD?: number;
  valueUSD?: number;
  chainId: number;
  change24h?: number;
}

export interface TokenMetadata {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  chainId: number;
}



/**
 * Get the correct Alchemy API URL for a specific chain and method
 */
function getAlchemyApiUrl(chainId: number): string {
  return alchemyClient.getApiUrl(chainId);
}

/**
 * Discover all ERC20 tokens in a wallet
 */
export async function discoverTokens(
  walletAddress: string,
  chainId: number
): Promise<Token[]> {
  try {
    const url = getAlchemyApiUrl(chainId);
    const result = await alchemyClient.fetchWithRetry(url, {
      jsonrpc: '2.0',
      method: 'alchemy_getTokenBalances',
      params: [walletAddress],
      id: 1,
    });

    const tokenBalances = result?.tokenBalances || [];

    // Filter out zero balances
    const nonZeroBalances = tokenBalances.filter(
      (token: any) => BigInt(token.tokenBalance || '0') > 0n
    );

    if (nonZeroBalances.length === 0) return [];

    // Fetch metadata results
    const tokenAddresses = nonZeroBalances.map((t: any) => t.contractAddress);
    const metadataResults = await alchemyClient.getBatchMetadata(tokenAddresses, chainId);

    // Fetch prices in batch to avoid rate limiting
    const priceMap = await getTokenPricesBatch(chainId, tokenAddresses);

    // If some prices are 0, try fetching by symbols
    const tokensMissingPrice = nonZeroBalances.filter((t: any) => {
        const lowerAddr = t.contractAddress.toLowerCase();
        return !priceMap[lowerAddr] || priceMap[lowerAddr].price === 0;
    });

    if (tokensMissingPrice.length > 0) {
        const symbolsToFetch = tokensMissingPrice.map((t: any, idx: number) => {
            const meta = metadataResults[nonZeroBalances.indexOf(t)];
            return { symbol: meta?.symbol, address: t.contractAddress, chainId };
        }).filter((t: any) => t.symbol);

        if (symbolsToFetch.length > 0) {
            const symbolPriceMap = await PriceService.getBulkPrices(symbolsToFetch as any);
            
            nonZeroBalances.forEach((t: any, index: number) => {
                const lowerAddr = t.contractAddress.toLowerCase();
                if (!priceMap[lowerAddr] || priceMap[lowerAddr].price === 0) {
                    const symbol = metadataResults[index]?.symbol;
                    const quote = symbol ? symbolPriceMap[symbol.toUpperCase()] : undefined;
                    if (quote) priceMap[lowerAddr] = quote;
                }
            });
        }
    }


    const tokensWithMetadata = nonZeroBalances.map((token: any, index: number) => {
        const metadata = metadataResults[index] || { symbol: 'UNKNOWN', name: 'Unknown Token', decimals: 18 };
        const balance = BigInt(token.tokenBalance || '0');
        const formatted = formatTokenBalance(balance, metadata.decimals);
        
        const priceData = priceMap[token.contractAddress.toLowerCase()] || { price: 0, change24h: 0 };

        return {
          address: token.contractAddress,
          symbol: metadata.symbol || 'UNKNOWN',
          name: metadata.name || 'Unknown Token',
          decimals: metadata.decimals || 18,
          logoURI: metadata.logo || undefined,
          balance: balance.toString(),
          balanceFormatted: formatted,
          priceUSD: priceData.price,
          valueUSD: priceData.price * parseFloat(formatted),
          change24h: priceData.change24h,
          chainId,
        };
    });

    // Sort by USD value (highest first)
    return tokensWithMetadata.sort((a: Token, b: Token) => (b.valueUSD || 0) - (a.valueUSD || 0));
  } catch (error) {
    console.error('Error discovering tokens:', error);
    return [];
  }
}

/**
 * Get multiple token prices in a single batch
 */
export async function getTokenPricesBatch(chainId: number, tokenAddresses: string[]): Promise<Record<string, { price: number; change24h: number }>> {
  if (tokenAddresses.length === 0) return {};
  
  try {
    const platformMap: Record<number, string> = {
      1: 'ethereum',
      137: 'polygon-pos',
      8453: 'base',
      42161: 'arbitrum-one',
      10: 'optimistic-ethereum',
      480: 'worldchain'
    };


    const platform = platformMap[chainId] || 'ethereum';
    const addressString = tokenAddresses.join(',').toLowerCase();
    
    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/token_price/${platform}?contract_addresses=${addressString}&vs_currencies=usd&include_24hr_change=true`,
      {
        headers: {
          'x-cg-demo-api-key': providerKey('COINGECKO_KEY') || '',
        },
      }
    );

    if (!response.ok) {
        const text = await response.text();
        if (response.status === 429 || text.includes('Throttled')) {
            console.warn('[CoinGecko] Batched request throttled. Reporting error.');
            return {
                error: 'PRICE_THROTTLED',
                errorMessage: 'Price feed rate-limited'
            } as any;
        }
        throw new Error(`CoinGecko Batch API error: ${response.status}`);
    }

    const data = await response.json();
    const result: Record<string, { price: number; change24h: number }> = {};
    
    tokenAddresses.forEach(addr => {
        const lowerAddr = addr.toLowerCase();
        const tokenData = data[lowerAddr];
        result[lowerAddr] = {
            price: tokenData?.usd || 0,
            change24h: tokenData?.usd_24h_change || 0
        };
    });
    
    return result;
  } catch (error) {
    console.error(`Error fetching batched prices for chain ${chainId}:`, error);
    return {};
  }
}

/**
 * Get token metadata (symbol, name, decimals)
 */
export async function getTokenMetadata(
  tokenAddress: string,
  chainId: number
): Promise<TokenMetadata> {
  try {
    const result = await alchemyClient.getTokenMetadata(tokenAddress, chainId);

    return {
      address: tokenAddress,
      symbol: result?.symbol || 'UNKNOWN',
      name: result?.name || 'Unknown Token',
      decimals: result?.decimals || 18,
      logoURI: result?.logo || undefined,
      chainId,
    };
  } catch (error) {
    console.error('Error fetching token metadata:', error);
    return {
      address: tokenAddress,
      symbol: 'UNKNOWN',
      name: 'Unknown Token',
      decimals: 18,
      chainId,
    };
  }
}

/**
 * Format token balance with decimals
 */
function formatTokenBalance(balance: bigint, decimals: number): string {
  if (balance === 0n) return '0';
  
  const divisor = BigInt(10 ** decimals);
  const wholePart = balance / divisor;
  const remainder = balance % divisor;
  
  if (remainder === 0n) {
    return wholePart.toString();
  }
  
  // Format with limited precision for extreme cases
  let fractional = remainder.toString().padStart(decimals, '0');
  
  // limit to 8 significant decimals to avoid layout explosion
  if (fractional.length > 8) {
    fractional = fractional.substring(0, 8);
  }
  
  const trimmed = fractional.replace(/0+$/, '');
  
  return trimmed ? `${wholePart}.${trimmed}` : wholePart.toString();
}

/**
 * Search for tokens by symbol or name
 */
export async function searchTokens(
  query: string,
  chainId: number,
  limit: number = 20
): Promise<TokenMetadata[]> {
  try {
    // Use 1inch token list
    const response = await fetch(
      `https://api.1inch.dev/token/v1.2/${chainId}/search?query=${encodeURIComponent(query)}&limit=${limit}`,
      {
        headers: {
          'Authorization': `Bearer ${providerKey('ONEINCH_API_KEY')}`,
        },
      }
    );

    const data = await response.json();
    
    return (data || []).map((token: any) => ({
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      decimals: token.decimals,
      logoURI: token.logoURI,
      chainId,
    }));
  } catch (error) {
    console.error('Error searching tokens:', error);
    return [];
  }
}



