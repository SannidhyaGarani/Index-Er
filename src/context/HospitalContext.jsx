import React, { createContext, useContext, useState, useCallback } from 'react';

const HospitalContext = createContext(null);

export const HospitalProvider = ({ children }) => {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info', subtitle = null) => {
    const id = Date.now();
    setToast({ id, message, type, subtitle });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  return (
    <HospitalContext.Provider value={{ toast, showToast }}>
      {children}
    </HospitalContext.Provider>
  );
};

export const useHospital = () => useContext(HospitalContext);
