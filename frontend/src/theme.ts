/**
 * EduFlow — theme tokens sourced from /app/design_guidelines.json
 * Do NOT introduce blues or purples; palette is deep forest green + warm off-whites.
 */
export const theme = {
  color: {
    surface: '#F5F6F8',
    onSurface: '#101828',
    surfaceSecondary: '#FFFFFF',
    onSurfaceSecondary: '#475467',
    surfaceTertiary: '#EAECF0',
    onSurfaceTertiary: '#344054',
    surfaceInverse: '#1D2939',
    onSurfaceInverse: '#FFFFFF',
    brand: '#0F5132',
    brandPrimary: '#198754',
    onBrandPrimary: '#FFFFFF',
    brandSecondary: '#D1E7DD',
    onBrandSecondary: '#0F5132',
    brandTertiary: '#E8F5E9',
    onBrandTertiary: '#198754',
    success: '#039855',
    onSuccess: '#FFFFFF',
    warning: '#F79009',
    onWarning: '#FFFFFF',
    error: '#D92D20',
    onError: '#FFFFFF',
    info: '#344054',
    border: '#EAECF0',
    borderStrong: '#D0D5DD',
    divider: '#F2F4F7',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 },
  radius: { sm: 6, md: 12, lg: 20, pill: 999 },
  font: {
    sm: 12,
    base: 14,
    lg: 16,
    xl: 20,
    '2xl': 24,
    display: 32,
  },
} as const;

export type RoleKey = 'admin' | 'hod' | 'teacher' | 'parent';
