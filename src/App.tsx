import { Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './api/client.ts';
import { AuthModal } from './components/AuthModal.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';
import { EventDetailPanel } from './components/EventDetailPanel.tsx';
import { MyTicketsView } from './components/MyTicketsView.tsx';
import { OrganizerStudioView } from './components/OrganizerStudioView.tsx';
import { StaffScannerView } from './components/StaffScannerView.tsx';
import type { BookingDto, EventDto, UserSummary } from './types.ts';
import {
  EventCoverImage,
  formatCents,
  formatEventDate,
} from './utils/format.tsx';

type AppTab = 'discover' | 'tickets' | 'organizer' | 'staff';

const CATEGORIES = ['All', 'Tech', 'Music', 'Design', 'Culinary', 'Exhibition'] as const;

export default function App() {
  const [tab, setTab] = useState<AppTab>('discover');
  const [user, setUser] = useState<UserSummary | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const [events, setEvents] = useState<EventDto[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sort, setSort] = useState<string>('date_asc');

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [resumeHold, setResumeHold] = useState<BookingDto | null>(null);

  const fetchEvents = useCallback(async () => {
    setLoadingEvents(true);
    setEventsError(null);
    try {
      const res = await api.listEvents({
        q: query,
        category,
        available: onlyAvailable,
        sort,
      });
      setEvents(res.events);
    } catch (err) {
      setEventsError(
        err instanceof ApiError ? err.message : 'Unable to load events'
      );
    } finally {
      setLoadingEvents(false);
    }
  }, [query, category, onlyAvailable, sort]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const selectedEvent =
    events.find((e) => e.id === selectedEventId) ?? null;

  const featuredEvent = events[0] ?? null;

  function handleAuthenticated(nextUser: UserSummary, nextToken: string) {
    setUser(nextUser);
    setToken(nextToken);
    if (nextUser.role === 'ORGANIZER') {
      setTab('organizer');
      setSelectedEventId(null);
    } else if (nextUser.role === 'STAFF') {
      setTab('staff');
      setSelectedEventId(null);
    }
  }

  function handleSignOut() {
    setUser(null);
    setToken(null);
    setResumeHold(null);
    setSelectedEventId(null);
    setTab('discover');
  }

  function handleResumeCheckout(booking: BookingDto) {
    setQuery('');
    setCategory('All');
    setOnlyAvailable(false);
    setResumeHold(booking);
    setSelectedEventId(booking.eventId);
    setTab('discover');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#discover"
            onClick={(e) => {
              e.preventDefault();
              setSelectedEventId(null);
              setResumeHold(null);
              setTab('discover');
            }}
            aria-label="DSA Group 40 Project home"
            className="whitespace-nowrap shrink-0"
          >
            <BrandLogo />
          </a>

          <nav
            aria-label="Primary"
            className="flex items-center gap-6 overflow-x-auto text-sm font-medium text-zinc-600"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedEventId(null);
                setResumeHold(null);
                setTab('discover');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === 'discover'
                  ? 'border-[#C83E2B] text-zinc-950'
                  : 'border-transparent hover:text-zinc-950'
              }`}
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEventId(null);
                setTab('tickets');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === 'tickets'
                  ? 'border-[#C83E2B] text-zinc-950'
                  : 'border-transparent hover:text-zinc-950'
              }`}
            >
              My Tickets
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEventId(null);
                setTab('organizer');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === 'organizer'
                  ? 'border-[#C83E2B] text-zinc-950'
                  : 'border-transparent hover:text-zinc-950'
              }`}
            >
              Organizer Studio
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEventId(null);
                setTab('staff');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === 'staff'
                  ? 'border-[#C83E2B] text-zinc-950'
                  : 'border-transparent hover:text-zinc-950'
              }`}
            >
              Door Check-In
            </button>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="py-2 px-4 text-xs font-medium text-zinc-950 border border-zinc-300 hover:border-zinc-950 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out ({user.name.split(' ')[0]})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="py-2 px-4 text-xs font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {tab === 'discover' && selectedEvent ? (
          <EventDetailPanel
            key={`${selectedEvent.id}:${resumeHold?.id ?? 'new'}`}
            event={selectedEvent}
            user={user}
            token={token}
            initialHeldBooking={
              resumeHold && resumeHold.eventId === selectedEvent.id
                ? resumeHold
                : null
            }
            onBack={() => {
              setSelectedEventId(null);
              setResumeHold(null);
            }}
            onRequireAuth={() => setAuthOpen(true)}
            onEventUpdated={fetchEvents}
            onNavigateTickets={() => {
              setSelectedEventId(null);
              setResumeHold(null);
              setTab('tickets');
            }}
          />
        ) : tab === 'discover' ? (
          <div className="max-w-7xl mx-auto px-6 py-10 space-y-12">
            {/* Editorial Split Hero */}
            {featuredEvent && !query && category === 'All' && !onlyAvailable && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-zinc-200">
                <div className="lg:col-span-5 p-8 md:p-10 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span className="font-medium text-zinc-900">
                        Featured Programme
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{featuredEvent.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatEventDate(featuredEvent.startsAt)}</span>
                    </div>

                    <h1 className="text-3xl md:text-5xl font-display font-bold tracking-tight text-zinc-950 [text-wrap:balance]">
                      {featuredEvent.title}
                    </h1>
                    <p className="text-sm md:text-base text-zinc-600 leading-relaxed max-w-md">
                      {featuredEvent.subtitle || featuredEvent.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-zinc-200 flex items-center justify-between gap-4">
                    <div className="text-xs text-zinc-600 tabular-nums">
                      <div>From {formatCents(featuredEvent.minPriceCents)}</div>
                      <div className="text-zinc-500 mt-0.5">
                        {featuredEvent.seatsRemaining} seats left ·{' '}
                        {featuredEvent.venue}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedEventId(featuredEvent.id)}
                      className="py-2.5 px-5 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors whitespace-nowrap shrink-0"
                    >
                      Explore Tickets
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 min-h-[280px] lg:min-h-[400px] overflow-hidden bg-zinc-900">
                  <EventCoverImage
                    src={featuredEvent.imageUrl}
                    alt={featuredEvent.title}
                    category={featuredEvent.category}
                    className="w-full h-full"
                  />
                </div>
              </section>
            )}

            {/* Search, Filter & Merge Sort Toolbar */}
            <section className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-md self-start">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        category === cat
                          ? 'bg-white text-zinc-950 shadow-sm'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search events, venues, cities..."
                      aria-label="Search events"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-300 bg-white focus:outline-none focus:border-zinc-950"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-zinc-700 px-2 py-2 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={onlyAvailable}
                      onChange={(e) => setOnlyAvailable(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#C83E2B]"
                    />
                    <span>Available only</span>
                  </label>

                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                    aria-label="Sort events"
                    className="px-3 py-2 text-xs border border-zinc-300 bg-white focus:outline-none focus:border-zinc-950"
                  >
                    <option value="date_asc">Sort: Soonest</option>
                    <option value="price_asc">Sort: Price Low to High</option>
                    <option value="price_desc">Sort: Price High to Low</option>
                    <option value="seats_desc">Sort: Most Seats Left</option>
                    <option value="title_asc">Sort: Alphabetical</option>
                  </select>
                </div>
              </div>

              {eventsError && (
                <div className="p-4 border border-red-200 bg-red-50 text-sm text-red-800">
                  {eventsError}
                </div>
              )}

              {loadingEvents ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-zinc-200 h-80 animate-pulse"
                    />
                  ))}
                </div>
              ) : events.length === 0 ? (
                <div className="bg-white border border-zinc-200 p-12 text-center space-y-3">
                  <p className="text-sm text-zinc-600">
                    No published events match your current filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setCategory('All');
                      setOnlyAvailable(false);
                    }}
                    className="py-2 px-4 text-xs font-medium border border-zinc-300 hover:border-zinc-950 transition-colors"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {events.map((ev) => {
                    const soldOut = ev.seatsRemaining === 0;
                    return (
                      <article
                        key={ev.id}
                        className="group bg-white border border-zinc-200 hover:border-zinc-400 transition-colors flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedEventId(ev.id)}
                          className="text-left flex-1 flex flex-col"
                        >
                          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100 border-b border-zinc-200">
                            <EventCoverImage
                              src={ev.imageUrl}
                              alt={ev.title}
                              category={ev.category}
                              className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          </div>

                          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                            <div className="space-y-2">
                              <div className="flex items-center gap-2 text-xs text-zinc-500">
                                <span className="font-medium text-zinc-700">
                                  {ev.category}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{ev.city}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatEventDate(ev.startsAt)}</span>
                              </div>
                              <h2 className="text-lg font-display font-semibold tracking-tight text-zinc-950 [text-wrap:balance]">
                                {ev.title}
                              </h2>
                              <p className="text-xs text-zinc-600">{ev.venue}</p>
                            </div>

                            <div className="pt-3 border-t border-zinc-100 flex items-center justify-between text-xs tabular-nums">
                              <span className="font-semibold text-zinc-950">
                                From {formatCents(ev.minPriceCents)}
                              </span>
                              <span
                                className={
                                  soldOut
                                    ? 'text-amber-700 font-medium'
                                    : 'text-zinc-500'
                                }
                              >
                                {soldOut
                                  ? 'Waitlist Open'
                                  : `${ev.seatsRemaining} seats left`}
                              </span>
                            </div>
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : null}

        {tab === 'tickets' && (
          <MyTicketsView
            user={user}
            token={token}
            onRequireAuth={() => setAuthOpen(true)}
            onBrowseEvents={() => setTab('discover')}
            onResumeCheckout={handleResumeCheckout}
            onInventoryChanged={fetchEvents}
          />
        )}

        {tab === 'organizer' && (
          <OrganizerStudioView
            user={user}
            token={token}
            onRequireAuth={() => setAuthOpen(true)}
            onCatalogChanged={fetchEvents}
          />
        )}

        {tab === 'staff' && (
          <StaffScannerView
            user={user}
            token={token}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}
      </main>

      <footer className="border-t border-zinc-200 bg-white mt-16">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span>DSA Group 40 Project — Event Ticketing & Booking Platform</span>
          <span>Payments are simulated; no real money moves.</span>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
