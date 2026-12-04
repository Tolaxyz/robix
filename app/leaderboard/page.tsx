import Link from "next/link";
import {
  Trophy,
  TrendingUp,
  BarChart3,
  Target,
  ArrowRight,
  Clock3,
} from "lucide-react";

export const metadata = {
  title: "Leaderboard | ROBIX",
  description: "Discover the top traders on ROBIX. Coming soon.",
};

const FEATURES = [
  {
    title: "Top Traders",
    description:
      "Discover the highest-performing traders ranked by profit and loss.",
    icon: TrendingUp,
  },
  {
    title: "Trading Volume",
    description: "Track the most active traders across supported NFT markets.",
    icon: BarChart3,
  },
  {
    title: "Win Rate",
    description:
      "Compare trading performance, consistency and successful positions.",
    icon: Target,
  },
];

export default function LeaderboardPage() {
  return (
    <main className="relative min-h-screen overflow-hidden px-4 sm:px-6 lg:px-10 pt-36 lg:pt-28 pb-36">
      {/* Background glow */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[400px] w-[600px] max-w-full rounded-full bg-lime-500/5 blur-[120px]" />

      <div className="relative mx-auto max-w-5xl">
        {/* Coming soon section */}
        <section className="flex flex-col items-center text-center py-10 sm:py-16">
          {/* Trophy icon */}
          <div className="relative mb-8">
            <div className="absolute inset-0 rounded-3xl bg-lime-400/20 blur-2xl" />

            <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-3xl border border-lime-500/30 bg-lime-500/10">
              <Trophy size={48} strokeWidth={1.5} className="text-lime-400" />
            </div>
          </div>

          {/* Subtitle */}
          <p className="mb-4 text-xs sm:text-sm font-semibold uppercase tracking-[0.3em] text-lime-400">
            The next level of trading
          </p>

          {/* Main heading */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white">
            Trading Leaderboard
          </h1>

          <h2 className="mt-3 text-3xl sm:text-4xl lg:text-5xl font-bold text-lime-400">
            Coming Soon
          </h2>

          <p className="mt-6 max-w-xl text-sm sm:text-base leading-relaxed text-zinc-400">
            Compete with traders, track your performance and climb the ranks of
            the ROBIX trading community. A new way to measure trading
            performance is coming.
          </p>

          {/* Development status */}
          <div className="mt-7 inline-flex items-center gap-2 rounded-full border border-lime-500/20 bg-lime-500/5 px-4 py-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" />
            <span className="text-xs font-medium text-lime-400">
              Currently under development
            </span>
          </div>
        </section>

        {/* Upcoming features */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;

            return (
              <div
                key={feature.title}
                className="group rounded-2xl border border-white/10 bg-zinc-900/50 p-6 backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-lime-500/40 hover:bg-lime-500/5"
              >
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-lime-500/20 bg-lime-500/10">
                  <Icon size={24} className="text-lime-400" />
                </div>

                <h3 className="mb-2 text-lg font-bold text-white">
                  {feature.title}
                </h3>

                <p className="text-sm leading-relaxed text-zinc-400">
                  {feature.description}
                </p>

                <div className="mt-5 flex items-center gap-2 text-xs text-zinc-500">
                  <Clock3 size={13} />
                  Coming soon
                </div>
              </div>
            );
          })}
        </section>

        {/* Call to action */}
        <section className="mt-10 flex flex-col items-center text-center">
          <Link
            href="/trade/stonkbrokers-434284142"
            className="inline-flex items-center justify-center gap-3 rounded-xl bg-lime-400 px-8 py-4 text-sm font-bold text-black shadow-lg shadow-lime-500/20 transition-all hover:bg-lime-300 active:scale-95"
          >
            Explore Markets
            <ArrowRight size={18} />
          </Link>

          <p className="mt-5 text-xs text-zinc-500">
            Explore NFT perpetual markets on the ROBIX testnet.
          </p>
        </section>
      </div>
    </main>
  );
}
