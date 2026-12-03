import Link from "next/link";

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3 group">
      <div
        className="
        h-10
        w-10
        rounded-2xl
        bg-gradient-to-br
        from-lime-400
        to-emerald-500
        shadow-lg
        shadow-lime-500/20
        group-hover:scale-105
        transition
        "
      />

      <div>
        <h1 className="font-bold text-lg">NFT Perps</h1>

        <p className="text-xs text-zinc-500">Trade NFT Floors</p>
      </div>
    </Link>
  );
}
