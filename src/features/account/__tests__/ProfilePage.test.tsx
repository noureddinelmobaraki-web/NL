import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const mockUpdateEq = vi.fn().mockResolvedValue({ error: null })
const mockUpdate = vi.fn(() => ({ eq: mockUpdateEq }))
const mockSingle = vi.fn().mockResolvedValue({
  data: { display_name: 'نور', avatar_url: null, bio: 'مرحبا' },
  error: null,
})
const mockUpload = vi.fn().mockResolvedValue({ error: null })
const mockGetPublicUrl = vi.fn(() => ({
  data: { publicUrl: 'https://x.supabase.co/storage/v1/object/public/avatars/u1/1.png' },
}))

vi.mock('../../../config/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(() => ({ single: mockSingle })) })),
      update: mockUpdate,
    })),
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      })),
    },
  },
  isSupabaseConfigured: true,
}))

const mockCloseProfile = vi.fn()
const mockSignOut = vi.fn().mockResolvedValue({ ok: true })

vi.mock('../../../context/AuthContext', () => {
  const sessionVal = {
    user: { id: 'u1', email: 'noureddinelmobaraki@gmail.com' },
    session: null,
    loading: false,
    isConfigured: true,
  };
  const actionsVal = {
    openAuthModal: vi.fn(),
    closeAuthModal: vi.fn(),
    openProfile: vi.fn(),
    closeProfile: mockCloseProfile,
    signOut: mockSignOut,
  };
  return {
    useAuth: () => ({ ...sessionVal, ...actionsVal }),
    useAuthOptional: () => ({ ...sessionVal, ...actionsVal }),
    useAuthSession: () => sessionVal,
    useAuthSessionOptional: () => sessionVal,
    useAuthActions: () => actionsVal,
    useAuthActionsOptional: () => actionsVal,
    useAuthOverlay: () => ({ isAuthModalOpen: false, isProfileOpen: true }),
  };
})

vi.mock('../../music/store/musicStore', () => ({
  useMusicStore: (selector: (s: any) => any) =>
    selector({
      favorites: ['fv-1', 'fv-2'],
      playlists: [
        { id: 'pl-1', name: 'تجربة', trackIds: [], createdAt: 0 },
      ],
      actions: {
        playTrack: vi.fn(),
        setQueue: vi.fn(),
      }
    }),
}))

vi.mock('../useMovieItems', () => ({
  useMovieItems: () => ({
    favoriteCount: 5,
    watchedCount: 0,
    watchlistCount: 0,
    has: () => false,
    toggle: vi.fn(),
  }),
}))

vi.mock('../components/AvatarCropModal', () => ({
  AvatarCropModal: ({ file, onConfirm }: { file: Blob; onConfirm: (b: Blob) => void }) => {
    queueMicrotask(() => onConfirm(file))
    return null
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
})

async function renderProfile() {
  const ProfilePage = (await import('../ProfilePage')).default
  render(<ProfilePage />)
}

describe('features/account/ProfilePage', () => {
  it('يعرض الهوية ويحمّل بيانات الملف', async () => {
    await renderProfile()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getAllByText('noureddinelmobaraki@gmail.com').length).toBeGreaterThan(0)
    await waitFor(() =>
      expect((screen.getByLabelText('Display Name') as HTMLInputElement).value).toBe('نور'),
    )
  })

  it('الحفظ يستدعي update على جدول profiles', async () => {
    await renderProfile()
    await waitFor(() => expect(mockSingle).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: /Save/i }))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'u1')
  })

  it('رفع صورة يحدّث avatar_url', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          archivePath: 'profiles/u1/avatars/1700000000000.webp',
          publicUrl:
            'https://broad-block-7bd7.nordinegb2018.workers.dev/studio/avatars/file?path=profiles%2Fu1%2Favatars%2F1700000000000.webp',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    try {
      await renderProfile()
      await waitFor(() => expect(mockSingle).toHaveBeenCalled())
      const file = new File(['x'], 'pic.png', { type: 'image/png' })
      const input = document.querySelector('.profile-avatar__input') as HTMLInputElement
      fireEvent.change(input, { target: { files: [file] } })
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1))
      expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/studio/avatars/upload')
      expect(mockUpload).not.toHaveBeenCalled()
      await waitFor(() =>
        expect(mockUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            avatar_url: expect.stringContaining('/studio/avatars/file'),
            avatar_archive_path: 'profiles/u1/avatars/1700000000000.webp',
          }),
        ),
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('تسجيل الخروج يستدعي signOut ثم يغلق', async () => {
    await renderProfile()
    await waitFor(() => expect(screen.getByLabelText('Display Name')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Log Out/i }))
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mockCloseProfile).toHaveBeenCalled())
  })

  it('يعرض عدادات الإحصائيات من المتجر', async () => {
    await renderProfile()
    await waitFor(() => expect(screen.getByLabelText('Display Name')).toBeTruthy())

    // favCount = 2 (من الـ mock)
    expect(screen.getByText('2')).toBeTruthy()
    // plCount = 1 (من الـ mock)
    expect(screen.getByText('1')).toBeTruthy()
    // favoriteCount = 5 (من الـ mock)
    expect(screen.getByText('5')).toBeTruthy()

    // التحقق من التسميات
    expect(screen.getByText('Favorite Song')).toBeTruthy()
    expect(screen.getByText('Playlist')).toBeTruthy()
    expect(screen.getByText('Favorite Movie')).toBeTruthy()
  })
})
