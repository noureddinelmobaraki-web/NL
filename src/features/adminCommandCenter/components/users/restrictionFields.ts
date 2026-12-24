/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared user feature restriction metadata used by both the 360-Degree User
 * Inspector Security tab and the Multi-User Bulk Controls modal.
 */

import type { UserRestrictedFeatures } from '../../types/adminCommandCenter.types';

export interface RestrictionFieldMeta {
  key: keyof UserRestrictedFeatures;
  labelAr: string;
  descAr: string;
}

export const RESTRICTION_FIELDS: readonly RestrictionFieldMeta[] = [
  {
    key: 'aiStudios',
    labelAr: 'تقييد استوديوهات الذكاء الاصطناعي',
    descAr: 'يمنع المستخدم من إرسال طلبات توليد الصور والفيديو والصوت والموسيقى',
  },
  {
    key: 'chat',
    labelAr: 'تقييد المحادثة الذكية',
    descAr: 'يمنع استخدام استوديو المحادثة',
  },
  {
    key: 'reviews',
    labelAr: 'تقييد كتابة المراجعات',
    descAr: 'يمنع نشر أو تعديل المراجعات المجتمعية',
  },
  {
    key: 'lists',
    labelAr: 'تقييد إنشاء القوائم',
    descAr: 'يمنع إنشاء القوائم المخصصة',
  },
  {
    key: 'uploads',
    labelAr: 'تقييد رفع الملفات',
    descAr: 'يمنع رفع الملفات والصور المخصصة',
  },
  {
    key: 'profileEdit',
    labelAr: 'تقييد تعديل البروفايل',
    descAr: 'يمنع تغيير الاسم أو النبذة أو الصورة',
  },
] as const;
