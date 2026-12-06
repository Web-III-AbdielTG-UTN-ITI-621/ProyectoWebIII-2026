import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
const isAccess = path => path === '/login' || path === '/register';
const routeKey = l => `${l.pathname}${l.search||''}${l.hash||''}`;
export default function ScrollToTop() {
  const location = useLocation();
  const previous = useRef(null);
  const background = useRef(null);
  useLayoutEffect(() => {
    const modalRoute = isAccess(location.pathname);
    if (modalRoute) {
      if (!previous.current || !isAccess(previous.current.pathname)) background.current = location.state?.backgroundLocation || previous.current;
    } else {
      const closing = previous.current && isAccess(previous.current.pathname) && background.current && routeKey(background.current) === routeKey(location);
      if (!closing && !location.state?.preserveScroll) window.scrollTo({top:0,left:0,behavior:'instant'});
      background.current = location;
    }
    previous.current = location;
  }, [location.pathname, location.key, location.state]);
  return null;
}
