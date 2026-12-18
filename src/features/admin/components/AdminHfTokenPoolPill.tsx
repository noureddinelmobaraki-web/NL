import React, { Suspense, lazy } from 'react';
import { isAdmin } from '../../../config/admin';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import type { AdminHfTokenPoolPillProps } from './AdminHfTokenPoolPillImpl';
export type { AdminHfPoolSlotTelemetry, AdminHfPoolStatusPayload, AdminHfTokenPoolPillProps } from './AdminHfTokenPoolPillImpl';

const AdminHfTokenPoolPillImpl = lazy(() =>
  import('./AdminHfTokenPoolPillImpl').then((m) => ({ default: m.AdminHfTokenPoolPillImpl })),
);

export const AdminHfTokenPoolPill: React.FC<AdminHfTokenPoolPillProps> = (props) => {
  const auth = useAuthSessionOptional();
  if (!isAdmin(auth?.user?.email)) return null;
  return (
    <Suspense fallback={null}>
      <AdminHfTokenPoolPillImpl {...props} />
    </Suspense>
  );
};
