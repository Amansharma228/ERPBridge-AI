import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Supplier } from '../data';

type Props = { suppliers: Supplier[]; large?: boolean };

// This import is intentionally deferred: react-three-fiber, Three.js and the
// WebGL scene should not be part of the dashboard's initial JavaScript chunk.
const SupplyNetwork = lazy(() => import('./SupplyNetwork'));

function Placeholder({ large = false, waitingForView = false }: { large?: boolean; waitingForView?: boolean }) {
  return (
    <div className={`network network-deferred-placeholder ${large ? 'network-large' : ''}`} role="status" aria-live="polite">
      <div className="network-deferred-glow" aria-hidden="true" />
      <div className="network-deferred-ring" aria-hidden="true"><span /></div>
      <strong>{waitingForView ? '3D supply network' : 'Preparing 3D network'}</strong>
      <span>{waitingForView ? 'Scroll to explore your suppliers' : 'Loading interactive visualization…'}</span>
    </div>
  );
}

// If a WebGL module cannot be downloaded, the rest of the dashboard stays usable.
class NetworkLoadBoundary extends Component<{ children: ReactNode; large: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) {
      return <div className={`network network-deferred-placeholder ${this.props.large ? 'network-large' : ''}`} role="alert">
        <strong>3D visualization unavailable</strong>
        <span>Inventory and supplier information remain available in the dashboard.</span>
      </div>;
    }
    return this.props.children;
  }
}

export default function DeferredSupplyNetwork({ suppliers, large = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(large);

  useEffect(() => {
    if (shouldLoad) return;
    const element = host.current;
    if (!element) return;
    if (!('IntersectionObserver' in window)) {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: '100px 0px', threshold: 0 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <div ref={host} className="network-deferred-host">
      {shouldLoad ? (
        <NetworkLoadBoundary large={large}>
          <Suspense fallback={<Placeholder large={large} />}>
            <SupplyNetwork suppliers={suppliers} large={large} />
          </Suspense>
        </NetworkLoadBoundary>
      ) : <Placeholder large={large} waitingForView />}
    </div>
  );
}
