'use client';
/** Where the chat cannot open yet and there is no internet, whoever has Nearby on is told that they can write all the same. */
import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { nearHere } from '@/lib/nearby/mark';

export function NearbyWayIn() {
  const tr = useT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const look = () => setShow(navigator.onLine === false && nearHere());
    look();
    window.addEventListener('online', look);
    window.addEventListener('offline', look);
    return () => { window.removeEventListener('online', look); window.removeEventListener('offline', look); };
  }, []);
  if (!show) return null;
  return (
    <div className="ld-screen" data-testid="nearby-way-in" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 60 }}>
      <div className="ld-bar">
        <p className="ld-meta" style={{ margin: '0 0 10px', textAlign: 'center' }}>{tr('There is no internet. You can write to your nearby contacts.')}</p>
        <a className="ld-btn ld-btn--primary" href="/nearby">{tr('Write by Bluetooth')}</a>
      </div>
    </div>
  );
}
