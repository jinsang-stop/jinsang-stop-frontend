import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "jinsangstop.micDeviceId";

export type MicDevice = { deviceId: string; label: string };

/**
 * 입력 장치 목록과 사용자가 고른 마이크.
 *
 * 고른 장치는 이 브라우저에만 기억한다. 장치 이름은 마이크 권한을 한 번 받은 뒤에야
 * 브라우저가 알려 주므로, 권한을 받은 뒤 `refresh()`를 다시 부른다.
 */
export function useMicDevices() {
  const [devices, setDevices] = useState<MicDevice[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    readStoredId(),
  );

  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    const all = await navigator.mediaDevices.enumerateDevices();
    const inputs = all
      .filter((device) => device.kind === "audioinput")
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `마이크 ${index + 1}`,
      }));
    setDevices(inputs);
    // 기억해 둔 장치가 빠졌으면(뽑았거나 바뀜) 기본 장치로 돌아간다.
    setSelectedId((current) =>
      current && inputs.some((device) => device.deviceId === current)
        ? current
        : null,
    );
  }, []);

  useEffect(() => {
    void refresh();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) {
      return;
    }
    const onChange = () => void refresh();
    mediaDevices.addEventListener("devicechange", onChange);
    return () => mediaDevices.removeEventListener("devicechange", onChange);
  }, [refresh]);

  const select = useCallback((deviceId: string | null) => {
    setSelectedId(deviceId);
    try {
      if (deviceId) {
        localStorage.setItem(STORAGE_KEY, deviceId);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등) — 이번 화면에서만 기억한다.
    }
  }, []);

  return { devices, selectedId, select, refresh };
}

function readStoredId(): string | null {
  try {
    return typeof localStorage === "undefined"
      ? null
      : localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
