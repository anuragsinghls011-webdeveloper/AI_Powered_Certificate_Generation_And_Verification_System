import { useState, useCallback, useRef, useEffect } from 'react';

/**
 * Custom hook for toast notification state management.
 * Cancels any pending auto-dismiss timer on rapid repeat notifications or unmount.
 */
export default function useNotification() {
  const [notification, setNotification] = useState({ message: '', type: '' });
  const timerRef = useRef(null);

  const showNotification = useCallback((message, type = 'success') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setNotification({ message, type });
    timerRef.current = setTimeout(() => {
      setNotification({ message: '', type: '' });
      timerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return { notification, showNotification };
}
