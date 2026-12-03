"use client";

import Navbar from "../layout/Navbar";
import Sidebar from "../layout/Sidebar";
import MobileNav from "../layout/MobileNav";

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#08090A] text-white">
      <Navbar />

      <div className="flex">
        <Sidebar />

        <main
          className="
            flex-1
            px-4
            lg:px-8
            pt-32
            pb-28
            lg:pb-8
            lg:ml-65
          "
        >
          {children}
        </main>
      </div>

      <MobileNav />
    </div>
  );
}
