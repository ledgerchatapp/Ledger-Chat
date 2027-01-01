"use client";

import React from 'react';
import { usePathname } from 'next/navigation';

/** The ground under every page but /connect and /chat, which bring their own. Light or dark is the stylesheet's (docs/design/DARK_MODE.md). */
export function UniversalEliteWallpaper() {
    const pathname = usePathname() ?? '/';
    // /connect and /chat manage their own wallpaper — skip the global overlay
    if (pathname.startsWith('/connect') || pathname.startsWith('/chat')) return null;

    return (
        <div
            className="fixed inset-0 pointer-events-none select-none overflow-hidden"
            style={{ zIndex: -1 }}
            aria-hidden="true"
        >
            <div className="absolute inset-0 bg-white" />
        </div>
    );
}
