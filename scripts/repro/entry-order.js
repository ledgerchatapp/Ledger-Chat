/**
 * scripts/repro/entry-order.js: the same pages in the same order, in every build.
 *
 * Next.js adds the pages in the order in which the disk finishes reading each folder, and webpack numbers the groups of code in that
 * order. So two builds of one commit could give another webpack-*.js, and since the styles are split per page (28 Dec 2026) another
 * style file too. Whoever compares our site with this repository (docs/ops/reproducible-builds.md) would see a difference that is not one.
 * Here the pages are put in order of their name just before webpack makes the groups.
 */
class EntryOrderPlugin {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap('EntryOrderPlugin', (compilation) => {
            compilation.hooks.seal.tap({ name: 'EntryOrderPlugin', stage: -1000 }, () => {
                const entries = [...compilation.entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
                compilation.entries.clear();
                for (const [name, entry] of entries) compilation.entries.set(name, entry);
            });
        });
    }
}
module.exports = { EntryOrderPlugin };
