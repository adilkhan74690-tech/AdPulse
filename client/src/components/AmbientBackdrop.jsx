export default function AmbientBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#09090B]"
      aria-hidden="true"
    >
      {/* Subtle organic ambient orbs (deep indigo, warm slate, muted teal at 8–12% opacity) */}
      <div
        className="absolute -top-48 left-[10%] h-[560px] w-[560px] rounded-full blur-[130px] animate-float"
        style={{ background: 'radial-gradient(circle, rgba(67, 56, 202, 0.12) 0%, transparent 70%)' }}
      />
      <div
        className="absolute top-[18%] -right-32 h-[520px] w-[520px] rounded-full blur-[140px]"
        style={{ background: 'radial-gradient(circle, rgba(13, 148, 136, 0.09) 0%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-[-160px] left-[30%] h-[520px] w-[680px] rounded-full blur-[150px]"
        style={{ background: 'radial-gradient(circle, rgba(100, 116, 139, 0.11) 0%, transparent 72%)' }}
      />
    </div>
  );
}
