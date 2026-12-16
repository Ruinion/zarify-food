/** The Shaeen Adolt wing: three feathers sweeping up. Drawn in the accent colour beside the name. */
export function Wing({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" fill="currentColor">
      <path d="M12 72C34 68 60 52 88 16C80 46 62 68 30 76Z M18 82C40 80 60 72 78 56C68 74 50 84 28 86Z M24 92C40 92 54 88 64 82C56 91 44 95 32 95Z" />
    </svg>
  );
}

/** The logo: the wing and the name. */
export function Brand({ className = "brand" }: { className?: string }) {
  return (
    <div className={className}>
      <span><Wing /></span>
      Shaeen Adolt
    </div>
  );
}
