'use client';
/** Where the chat cannot open yet and there is no internet: by Bluetooth for whoever has it on, and the direct link where it is kept. */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { nearHere } from '@/lib/nearby/mark';
import { useDirectHere } from '@/components/direct/DirectWay';

export function NearbyWayIn() {
  const tr = useT();
  const [offline, setOffline] = useState(false), [near, setNear] = useState(false), direct = useDirectHere(offline);
  useEffect(() => {
    const look = () => { setOffline(navigator.onLine === false); setNear(nearHere()); };
    look();
    window.addEventListener('online', look);
    window.addEventListener('offline', look);
    return () => { window.removeEventListener('online', look); window.removeEventListener('offline', look); };
  }, []);
  if (!offline || (!near && !direct)) return null;
  return (
    <div className="ld-screen" data-testid="nearby-way-in" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 60 }}>
      <div className="ld-bar">
        <p className="ld-meta" style={{ margin: '0 0 10px', textAlign: 'center' }}>{near ? tr('There is no internet. You can write to your nearby contacts.') : tr('There is no internet. You can talk with somebody next to you.')}</p>
        {near ? <a className="ld-btn ld-btn--primary" href="/nearby">{tr('Write by Bluetooth')}</a> : null}
        {direct ? <a className={`ld-btn ld-btn--${near ? 'secondary' : 'primary'}`} style={near ? { marginTop: 8 } : undefined} href="/direct">{tr('Direct link')}</a> : null}
      </div>
    </div>
  );
}
