import { type AudioInputDevice, toAudioCaptureError } from "@fm-notes/platform";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlatform } from "../../providers/platform";

const STORAGE_KEY = "fm-notes:audio-input-device-id";

function readStoredDeviceId(): string | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value?.trim() ? value : null;
  } catch {
    return null;
  }
}

function writeStoredDeviceId(deviceId: string | null) {
  try {
    if (deviceId) {
      window.localStorage.setItem(STORAGE_KEY, deviceId);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignora bloqueos de almacenamiento (p. ej. modo privado estricto).
  }
}

/**
 * Gestiona la lista de micrófonos disponibles, la preferencia guardada en `localStorage`
 * y la actualización en caliente al conectar o desconectar dispositivos.
 */
export function useAudioInputDevices() {
  const { audioCapture } = usePlatform();
  const [devices, setDevices] = useState<AudioInputDevice[]>([]);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(readStoredDeviceId);
  const [loading, setLoading] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  const selectDevice = useCallback((deviceId: string | null) => {
    const normalized = deviceId?.trim() ? deviceId : null;
    setSelectedDeviceId(normalized);
    writeStoredDeviceId(normalized);
  }, []);

  const refresh = useCallback(
    async ({ requestPermission = false } = {}) => {
      const requestId = ++requestIdRef.current;
      setLoading(true);
      if (requestPermission) setPermissionError(null);
      try {
        const result = await audioCapture.listMicrophones({ requestPermission });
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        setDevices(result.devices);
        setNeedsPermission(result.needsPermission);
        if (!result.needsPermission) {
          setSelectedDeviceId((current) => {
            if (!current) return null;
            if (result.devices.some((d) => d.deviceId === current)) return current;
            // Si el dispositivo guardado ya no existe, vuelve al predeterminado.
            writeStoredDeviceId(null);
            return null;
          });
        }
      } catch (err) {
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        if (requestPermission) {
          setPermissionError(toAudioCaptureError(err, "mic").message);
        }
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [audioCapture],
  );

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = audioCapture.onDevicesChanged(() => {
      void refresh({ requestPermission: false });
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [audioCapture, refresh]);

  const clearPermissionError = useCallback(() => setPermissionError(null), []);

  return {
    devices,
    needsPermission,
    selectedDeviceId,
    loading,
    permissionError,
    selectDevice,
    refresh,
    clearPermissionError,
  };
}
