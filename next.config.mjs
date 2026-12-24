/** @type {import('next').NextConfig} */
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  serverExternalPackages: ["pdfjs-dist"],
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/**" }]
      : [],
  },
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // Nhúng CSS thẳng vào trang để trình duyệt trong Zalo, Messenger... vẫn có giao diện dù không tải được file CSS riêng
    inlineCss: true,
  },
  async headers() {
    return [
      {
        // Trang HTML không lưu đệm, tránh trình duyệt trong ứng dụng giữ bản cũ
        source: "/((?!_next/static|_next/image|animations|icon.svg).*)",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
