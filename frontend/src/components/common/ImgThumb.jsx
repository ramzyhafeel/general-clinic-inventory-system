export default function ImgThumb({ src, alt }) {
  const fallback =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">
        <rect width="100%" height="100%" fill="#f1f5f9"/>
        <text x="50%" y="52%" text-anchor="middle" font-family="Arial" font-size="10" fill="#64748b">No Image</text>
      </svg>
    `);

  return (
    <img
      src={src || fallback}
      alt={alt || "image"}
      className="w-9 h-9 rounded-lg object-cover border border-slate-200 bg-slate-100"
      onError={(e) => {
        e.currentTarget.src = fallback;
      }}
    />
  );
}
