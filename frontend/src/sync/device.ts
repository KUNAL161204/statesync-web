export interface DeviceIdentity {
  deviceId: string;
  deviceLabel: string;
  dbName: string;
  userId: string;
  workspaceId: string;
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function detectDeviceLabel(): string {
  const ua = navigator.userAgent;
  const browser = ua.includes('Edg')
    ? 'Edge'
    : ua.includes('Chrome')
      ? 'Chrome'
      : ua.includes('Firefox')
        ? 'Firefox'
        : ua.includes('Safari')
          ? 'Safari'
          : 'Browser';

  const platform = /Android/i.test(ua)
    ? 'Android Device'
    : /iPhone|iPad/i.test(ua)
      ? 'iOS Device'
      : /Windows/i.test(ua)
        ? 'Windows Laptop'
        : /Mac/i.test(ua)
          ? 'MacBook'
          : 'Desktop';

  return `${browser} (${platform})`;
}

export function getDeviceIdentity(): DeviceIdentity {
  const params = new URLSearchParams(window.location.search);
  const urlDevice = params.get('device')?.trim();
  const urlLabel = params.get('label')?.trim();

  if (urlDevice) {
    const cleanId = urlDevice.replace(/[^a-zA-Z0-9_-]/g, '');
    const defaultLabel =
      urlLabel ||
      (cleanId.toLowerCase().includes('tablet')
        ? 'Tablet B (Simulated)'
        : cleanId.toLowerCase().includes('phone')
          ? 'Phone C (Simulated)'
          : `Device ${cleanId}`);

    return {
      deviceId: cleanId,
      deviceLabel: defaultLabel,
      dbName: `statesync_db_${cleanId}`,
      userId: 'demo-user',
      workspaceId: 'demo-workspace-01',
    };
  }

  let storedId = localStorage.getItem('statesync_device_id');
  if (!storedId) {
    storedId = `dev-${generateUUID().slice(0, 8)}`;
    localStorage.setItem('statesync_device_id', storedId);
  }

  return {
    deviceId: storedId,
    deviceLabel: detectDeviceLabel(),
    dbName: `statesync_db_${storedId}`,
    userId: 'demo-user',
    workspaceId: 'demo-workspace-01',
  };
}

export function getApiBaseUrl(): string {
  const host = window.location.hostname || 'localhost';
  return `http://${host}:8000`;
}

export function getWsBaseUrl(): string {
  const host = window.location.hostname || 'localhost';
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${host}:8000`;
}