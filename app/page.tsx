
"use client";

import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  CalendarDays,
  Sparkles,
  ClipboardCheck,
  History,
  BarChart3,
  Settings,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  Clock3,
  CheckCircle2,
  Send,
  Menu,
  X,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Clients", icon: Users },
  { name: "Message Generator", icon: Sparkles },
  { name: "Campaigns", icon: MessageSquare },
  { name: "Festival Calendar", icon: CalendarDays },
  { name: "15-Day Scheduler", icon: Clock3 },
  { name: "Approvals", icon: ClipboardCheck },
  { name: "Message History", icon: History },
  { name: "Reports", icon: BarChart3 },
  { name: "Settings", icon: Settings },
];

const stats = [
  { title: "Total Clients", value: "0", note: "Registered clients", icon: Users },
  { title: "Pending Approvals", value: "0", note: "Awaiting your review", icon: ClipboardCheck },
  { title: "Messages Sent", value: "0", note: "Campaign messages", icon: Send },
  { title: "Upcoming Campaigns", value: "0", note: "Scheduled campaigns", icon: CalendarDays },
];

export default function Dashboard() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
        mobileMenu ? "translate-x-0" : "-translate-x-full"
      }`}>

        <div className="flex h-20 items-center justify-between border-b px-6">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-blue-700">
              AUTODIGIX
            </h1>
            <p className="text-xs text-slate-500">WhatsApp Automation</p>
          </div>
          <button onClick={() => setMobileMenu(false)} className="lg:hidden">
            <X size={21} />
          </button>
        </div>

        <div className="px-4 py-5">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.name;

              return (
                <button
                  key={item.name}
                  onClick={() => {
                    setActivePage(item.name);
                    setMobileMenu(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
                    active
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Icon size={19} />
                  {item.name}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto border-t p-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-700 font-bold text-white">
                M
              </div>
              <div>
                <p className="text-sm font-semibold">Admin</p>
                <p className="text-xs text-slate-500">Autodigix Workspace</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileMenu && (
        <div
          onClick={() => setMobileMenu(false)}
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
        />
      )}

      {/* Main area */}
      <main className="min-h-screen lg:ml-64">

        {/* Header */}
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="lg:hidden">
              <Menu size={23} />
            </button>
            <div>
              <h2 className="text-lg font-bold">{activePage}</h2>
              <p className="text-xs text-slate-500">
                Autodigix / {activePage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-lg border bg-slate-50 px-3 py-2 md:flex">
              <Search size={16} className="text-slate-400" />
              <input
                placeholder="Search..."
                className="w-36 bg-transparent text-sm outline-none"
              />
            </div>
            <button className="relative rounded-lg border p-2">
              <Bell size={19} />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500" />
            </button>
            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-blue-700 font-semibold text-white sm:flex">
              M
            </div>
          </div>
        </header>

        {/* Dashboard content */}
        <div className="p-5 md:p-8">

          <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Welcome to Autodigix
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Manage your clients, campaigns and WhatsApp communications.
              </p>
            </div>

            <button
              onClick={() => setActivePage("Clients")}
              className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
            >
              <Plus size={18} />
              Add Client
            </button>
          </div>

          {/* KPI cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <div key={stat.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-500">
                      {stat.title}
                    </p>
                    <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                      <Icon size={20} />
                    </div>
                  </div>
                  <h3 className="mt-4 text-3xl font-bold">{stat.value}</h3>
                  <p className="mt-1 text-xs text-slate-500">{stat.note}</p>
                </div>
              );
            })}
          </div>

          {/* Campaign and approval panels */}
          <div className="mt-7 grid grid-cols-1 gap-5 xl:grid-cols-3">

            <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-2">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">Campaign Overview</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Your WhatsApp campaign activity
                  </p>
                </div>
                <button
                  onClick={() => setActivePage("Campaigns")}
                  className="text-sm font-semibold text-blue-700"
                >
                  View All
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {[
                  ["15-Day Follow-ups", "0", Clock3],
                  ["Festival Campaigns", "0", CalendarDays],
                  ["Approved Messages", "0", CheckCircle2],
                  ["Failed Messages", "0", MessageSquare],
                ].map(([label, value, Icon]: any) => (
                  <div key={label} className="rounded-lg bg-slate-50 p-4">
                    <Icon size={20} className="text-blue-700" />
                    <p className="mt-3 text-2xl font-bold">{value}</p>
                    <p className="mt-1 text-xs text-slate-500">{label}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-bold text-slate-900">Approval Center</h3>
              <p className="mt-1 text-xs text-slate-500">
                Review messages before sending
              </p>

              <div className="mt-6 flex flex-col items-center rounded-lg bg-slate-50 px-4 py-8 text-center">
                <ClipboardCheck size={35} className="text-slate-400" />
                <p className="mt-3 text-sm font-semibold">No pending approvals</p>
                <p className="mt-1 text-xs text-slate-500">
                  New AI-generated messages will appear here.
                </p>
              </div>

              <button
                onClick={() => setActivePage("Approvals")}
                className="mt-4 w-full rounded-lg border border-blue-200 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                Open Approval Center
              </button>
            </section>
          </div>

          {/* Integration status */}
          <section className="mt-7 rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-bold text-slate-900">System Integration Status</h3>
            <p className="mt-1 text-xs text-slate-500">
              Services will become active as we complete development.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Next.js Dashboard", "Active", "green"],
                ["Supabase Database", "Not Connected", "amber"],
                ["Cloudflare AI", "Not Connected", "amber"],
                ["WhatsApp Cloud API", "Not Connected", "amber"],
              ].map(([name, status, color]) => (
                <div key={name} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">{name}</p>
                    <p className={`mt-1 text-xs ${color === "green" ? "text-green-600" : "text-amber-600"}`}>
                      {status}
                    </p>
                  </div>
                  <span className={`h-2.5 w-2.5 rounded-full ${color === "green" ? "bg-green-500" : "bg-amber-400"}`} />
                </div>
              ))}
            </div>
          </section>

          <p className="mt-8 text-center text-xs text-slate-400">
            Autodigix WhatsApp Automation • Admin Workspace
          </p>

        </div>
      </main>
    </div>
  );
}
