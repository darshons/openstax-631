import logo from "../assets/openstax-logo.svg";

// The OpenStax logo with the course number set beside it.
export function Logo({ big = false }: { big?: boolean }) {
  return <span className={`logo ${big ? "big" : ""}`} aria-label="OpenStax 631"><img src={logo} alt="OpenStax" /><b>631</b></span>;
}

const PATHS: Record<string, JSX.Element> = {
  read: <><path d="M4 5.5C6.5 4 9.5 4 12 5.5v13C9.5 17 6.5 17 4 18.5z" /><path d="M20 5.5C17.5 4 14.5 4 12 5.5v13c2.500-1.500 5.500-1.500 8 0z" /></>,
  practice: <><path d="M4 20l1-4.500L15.500 5l3.500 3.500L8.500 19z" /><path d="M13.500 7l3.500 3.500" /></>,
  critique: <><circle cx="10.500" cy="10.500" r="6" /><path d="M15 15l5 5" /></>,
  experiment: <><path d="M12 21v-9" /><path d="M12 13c0-4-3-6-7-6 0 4 3 6 7 6z" /><path d="M12 11c0-3.500 2.500-6 7-6 0 4-3 6-7 6z" /></>,
  game: <path d="M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9z" />,
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  star: <path d="M12 3.500l2.600 5.300 5.900.900-4.300 4.100 1 5.800L12 16.900l-5.200 2.700 1-5.800L3.500 9.700l5.900-.900z" fill="currentColor" />,
};
export function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
