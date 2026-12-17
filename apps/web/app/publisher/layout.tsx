import type { ReactNode } from 'react';
import { Radio } from 'lucide-react';
import './portal.css';
export const metadata = {
  title: 'Publisher portal · Meridian',
  robots: { index: false, follow: false },
};
export default function PublisherLayout({ children }: { children: ReactNode }) {
  return (
    <main className="pubPortal">
      <header>
        <span>
          <Radio size={23} />
        </span>
        Meridian <small>Publisher portal</small>
      </header>
      {children}
    </main>
  );
}
