/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Top-Level Admin Command Center Host mounted once inside `App.tsx`.
 * Strictly gated behind `isAdmin(auth?.user?.email)` -> ZERO DOM for non-admins/guests.
 */

import React, { lazy, Suspense, useEffect, useState } from 'react';
import { isAdmin } from '../../config/admin';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  closeAdminCommandCenter,
  getAdminCommandCenterOpen,
  subscribeAdminCommandCenter,
  syncAdminCommandCenterFromLocation,
} from './adminCommandCenterBus';

const AdminDashboard = lazy(() =>
  import('./AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

export const AdminCommandCenterHost: React.FC = () => {
  const auth = useAuthSessionOptional();
  const canAccess = isAdmin(auth?.user?.email);
  const [open, setOpen] = useState<boolean>(() => getAdminCommandCenterOpen());

  useEffect(() => {
    const unsub = subscribeAdminCommandCenter(setOpen);
    const onPopState = () => {
      syncAdminCommandCenterFromLocation();
    };
    window.addEventListener('popstate', onPopState);
    syncAdminCommandCenterFromLocation();
    return () => {
      unsub();
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  if (!canAccess || !open) return null;

  return (
    <Suspense fallback={null}>
      <AdminDashboard onClose={closeAdminCommandCenter} />
    </Suspense>
  );
};
