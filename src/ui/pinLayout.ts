type Position = { x: number; y: number } | null | undefined;
type Rect = { left: number; top: number; right: number; bottom: number };
const intersects = (a: Rect, b: Rect) => a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top;

/** Allocate the labels in reading order. Measure on resize or text changes,
 * never in the animation loop. Markers stay at their geographic positions. */
export function pinLayout(root: HTMLElement) {
  const panel = root.parentElement!.querySelector('.experiment')!;
  const avoid = [...root.parentElement!.querySelectorAll('.lens, .views, .voyage-clock, .start-voyage')];
  let right = 0, bottom = 0;
  let reserved: Rect[] = [];
  const labels = [...root.children].map(node => {
    const el = node as HTMLElement, text = el.querySelector('span')!;
    const ghost = el.classList.contains('pin-ghost');
    return { el, text, ghost, pad: ghost ? 15 : el.classList.contains('pin-ship') ? 19 : 9, width: 0, height: 0 };
  });
  const measure = () => {
    const b = panel.getBoundingClientRect();
    right = (b.left>5 ? b.left : innerWidth)-6;
    bottom = b.left>5 ? innerHeight-58 : b.top-6;
    reserved = avoid.map(el=>el.getBoundingClientRect());
    for (const l of labels) {
      if (l.el.hidden) continue;
      const r = l.text.getBoundingClientRect();
      l.width = r.width;
      l.height = r.height;
    }
  };
  const ro = new ResizeObserver(measure);
  for (const node of [panel,...avoid,...labels.map(l=>l.text)]) ro.observe(node);
  addEventListener('resize',measure);
  measure();
  return {
    close() { ro.disconnect(); removeEventListener('resize',measure); },
    draw(points: Position[]) {
      const covered = [...reserved];
      const dots: Rect[] = [];
      labels.forEach(({el,pad},i)=>{
        const p = points[i];
        const radius = pad-4;
        const hide = !p || p.x<4 || p.x>right || p.y<45 || p.y>bottom ||
          dots.some(q=>p.x>q.left-radius && p.x<q.right+radius && p.y>q.top-radius && p.y<q.bottom+radius);
        if (el.hidden!==hide) el.hidden=hide;
        if (!p || hide) return;
        dots.push({left:p.x-radius, right:p.x+radius, top:p.y-radius, bottom:p.y+radius});
        el.style.transform=`translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
      });
      covered.push(...dots);
      labels.forEach(({el,text,width,height,ghost,pad},i)=>{
        const p=points[i];
        if (!p || el.hidden) return;
        for (const dy of [0,-26,26,-43,43]) {
          for (const left of [ghost,!ghost]) {
            const x=p.x+(left ? -pad-width : pad), y=p.y+dy;
            const box={left:x-2,right:x+width+2,top:y-height/2-2,bottom:y+height/2+2};
            if (box.left<4 || box.right>right || box.top<45 || box.bottom>bottom ||
              covered.some(other=>intersects(box,other))) continue;
            covered.push(box);
            el.classList.toggle('left',left);
            text.style.visibility='';
            text.style.transform=dy ? `translateY(${dy}px)` : '';
            return;
          }
        }
        text.style.visibility='hidden';
      });
    }
  };
}
