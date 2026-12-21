import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Home-screen icon for iOS: the app icon drawn at the size Safari asks for. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(180deg, #0C1B22 0%, #16323B 100%)',
        color: '#E8ECEB',
        fontSize: 112,
        fontWeight: 700,
        fontFamily: 'sans-serif',
      }}
    >
      t<span style={{ color: '#E8A33D' }}>.</span>
    </div>,
    size
  );
}
