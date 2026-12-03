export default function Hero() {
  return (
    <section className="pt-10 pb-12">
      <div className="flex flex-col">
        <p className="uppercase tracking-[7px] text-lime-400 text-lg">
          NFT PERPS
        </p>

        <p className="uppercase tracking-[5px] text-zinc-300 text-lg">
          TRADE NFT FLOORS
        </p>

        {/* Spacer */}
        <div className="h-12"></div>

        <h1 className="text-5xl lg:text-6xl font-bold">Discover</h1>

        <h1 className="text-5xl lg:text-6xl font-bold bg-gradient-to-r from-lime-400 to-emerald-400 text-transparent bg-clip-text">
          NFT Markets
        </h1>
      </div>

      <div className="h-[3px] w-44 rounded-full bg-gradient-to-r from-lime-500 to-transparent mb-10" />

      <p className="text-zinc-400 text-1xl max-w-2xl leading-relaxed">
        Long and short NFT floor prices with leverage.
      </p>
      <p className="text-zinc-400 text-1xl max-w-2xl leading-relaxed">
        Trade collections like StonkBrokers, Coattail Brokers and CCFF00.
      </p>
    </section>
  );
}
