import type { Kit } from './hulls';

type RGB = [number, number, number];
const ivory: RGB = [.79,.81,.77], steel: RGB = [.23,.28,.31], navy: RGB = [.014,.048,.083];
const brass: RGB = [.9,.45,.045], black: RGB = [.009,.015,.022], paint: RGB = [.86,.13,.034];
// The material channel travels with the model, including its roll and pitch.
const LAMP = 5, GLASS = 6, FOAM = 7;

function tanker(k: Kit) {
  // Pipe racks, cross-deck manifolds, inspection hatches and valves.
  for (const z of [-.024, -.015, .015, .024]) {
    k.box(-.34,.366,.066,.071,z-.0023,z+.0023,ivory);
    for (let x = -.32; x < .33; x += .071) k.box(x,x+.003,.064,.073,z-.0036,z+.0036,steel);
  }
  for (let x = -.31; x < .33; x += .08) {
    k.box(x,x+.006,.05,.066,-.03,.03,steel);
    k.box(x-.006,x+.012,.071,.074,-.005,.005,brass);
    for (const s of [-1,1]) {
      const z = .047*s;
      k.box(x,x+.023,.05,.058,z-.011,z+.011,paint);
      k.box(x+.004,x+.019,.058,.061,z-.008,z+.008,steel);
      k.box(x+.008,x+.014,.061,.071,z-.003,z+.003,ivory);
      k.box(x+.006,x+.016,.071,.073,z-.005,z+.005,brass);
    }
  }
  for (const x of [-.032,-.02,-.008,.004,.016]) {
    k.box(x,x+.006,.074,.08,-.075,.075,ivory);
    for (const z of [-.073,.073]) k.box(x-.002,x+.008,.072,.082,z-.003,z+.003,paint);
  }
  for (const x of [-.296,.284]) {
    k.box(x,x+.006,.052,.115,-.004,.004,steel);
    k.box(x-.003,x+.009,.115,.118,-.006,.006,brass);
  }
}

function gasCarrier(k: Kit) {
  // Inspection catwalk over the four tanks, separate from the transfer pipes.
  for (let j = 0; j < 4; j++) {
    const x = -.27 + j*.165;
    k.box(x-.016,x+.016,.131,.143,-.016,.016,steel);
    k.box(x-.018,x+.018,.143,.146,-.018,.018,brass);
    k.box(x-.004,x+.004,.146,.159,-.004,.004,ivory);
    for (const z of [-.073,.073]) k.box(x-.06,x+.06,.062,.067,z-.002,z+.002,brass);
    const arc = (u: number, dz: number) => [x+.074*Math.cos(u),.062+.074*Math.sin(u),dz];
    for (let i = 0; i < 10; i++) {
      const a = i*Math.PI/10, b = (i+1)*Math.PI/10;
      k.quad(arc(a,-.004),arc(a,.004),arc(b,.004),arc(b,-.004),steel);
    }
  }
  k.box(-.366,.318,.142,.146,-.008,.008,steel);
  for (const z of [-.069,.069]) {
    k.box(-.35,.336,.081,.087,z-.003,z+.003,paint);
    for (let x = -.35; x < .33; x += .0825) k.box(x,x+.003,.062,.081,z-.002,z+.002,navy);
  }
}

function bulker(k: Kit) {
  for (let i = 0; i < 7; i++) {
    const x = -.34+i*.104;
    for (let j = 0; j < 6; j++) {
      const a = x+.004+j*.012;
      k.box(a,a+.003,.068,.071,-.048,.048,steel);
    }
    if (i%2 === 0) continue;
    const c = x+.088;
    k.box(c-.01,c+.01,.052,.087,-.01,.01,ivory);
    k.box(c-.017,c+.013,.114,.13,-.011,.011,brass);
    k.box(c-.009,c+.015,.117,.127,-.012,.012,navy);
    k.box(c-.004,c+.001,.13,.153,-.003,.003,brass);
    for (const z of [-.004,.004]) {
      k.quad([c,.153,z],[c+.066,.127,z],[c+.066,.125,z],[c,.151,z],black);
      k.quad([c,.151,z],[c-.017,.13,z],[c-.017,.128,z],[c,.149,z],black);
    }
    k.box(c+.06,c+.063,.099,.125,-.002,.002,black);
    k.box(c+.055,c+.068,.094,.1,-.005,.005,brass);
  }
}

function carCarrier(k: Kit) {
  // Recessed roll-on ramps and ventilation along the enclosed decks.
  for (const z of [-.077,.077]) {
    for (let x = -.45; x < .285; x += .052) {
      k.box(x,x+.035,.129,.135,z-.0007,z+.0007,steel);
      k.box(x,x+.035,.14,.146,z-.0007,z+.0007,steel);
    }
    k.box(-.483,-.40,.061,.125,z-.001,z+.001,navy);
    k.box(-.478,-.405,.063,.12,z-.002,z+.002,steel);
    for (let x = -.47; x < -.405; x += .01) k.box(x,x+.004,.063,.12,z-.003,z+.003,ivory);
  }
  k.box(-.492,-.49,.065,.132,-.068,.068,navy);
  k.box(-.494,-.492,.068,.129,-.061,.061,steel);
  for (let z = -.06; z < .06; z += .012) k.box(-.496,-.494,.069,.128,z,z+.003,ivory);
  k.box(-.385,-.329,.16,.202,-.027,.027,brass);
  k.box(-.386,-.328,.192,.204,-.028,.028,navy);
  k.box(.277,.284,.178,.218,-.003,.003,ivory);
  for (let x = -.28; x < .22; x += .104) {
    for (const z of [-.05,.05]) {
      k.box(x,x+.05,.16,.168,z-.01,z+.01,ivory);
      k.box(x+.004,x+.046,.168,.17,z-.008,z+.008,steel);
    }
  }
}

/** Additional close-range fittings use the same local units as the fleet models.
 * One cached kit per class, independent of the number of ships in the world. */
export function outfit(k: Kit, cls: number) {
  const x = [-.179,-.41,-.41,-.42,.277][cls];
  const roof = [.153,.138,.155,.14,.178][cls], deck = [.047,.05,.062,.052,.06][cls];
  const w = [.074,.0819,.078,.078,.078][cls];
  if (cls === 1) tanker(k);
  if (cls === 2) gasCarrier(k);
  if (cls === 3) bulker(k);
  if (cls === 4) carCarrier(k);
  for (const s of [-1,1]) {
    const wing = (cls === 4 ? .079 : w*1.05)*s;
    k.box(x-.022,x+.033,roof-.014,roof-.004,wing-.001,wing+.001,navy,GLASS);
    k.box(x-.022,x+.033,roof,roof+.002,wing-.002,wing+.002,ivory);
    k.box(x+.027,x+.034,roof+.002,roof+.006,wing-.003,wing+.003,
      s>0?[.02,1,.48]:[1,.025,.01],LAMP);
    const rail = s*(w-.004);
    if (cls !== 0) {
      const h = cls === 4 ? .16 : deck;
      k.box(-.46,.304,h,h+.002,rail-.001,rail+.001,brass);
      k.box(-.46,.304,h+.008,h+.009,rail-.00075,rail+.00075,ivory);
      for (let a = -.46; a < .302; a += .027) k.box(a,a+.0014,h,h+.009,rail-.0007,rail+.0007,ivory);
    }
    if (cls !== 4) {
      const z = s*w*.824;
      k.box(x-.026,x+.018,deck+.019,deck+.022,z-.008,z+.008,steel);
      k.box(x-.020,x+.012,deck+.032,deck+.037,z-.005,z+.005,paint);
      k.box(x-.014,x+.006,deck+.037,deck+.039,z-.004,z+.004,navy);
      for (let j = 0; j < 3; j++) {
        const y = roof-.024-j*.015;
        k.box(x-.03,x+.031,y,y+.002,z-.004,z+.004,ivory);
      }
    }
  }
  k.box(x-.003,x+.003,roof+.024,roof+.027,-.03,.03,steel);
  k.box(x-.004,x+.004,roof+.038,roof+.041,-.015,.015,ivory);
  k.box(x-.019,x-.01,roof,roof+.014,-.017,-.008,ivory);
  k.box(x-.035,x-.033,roof-.014,roof-.005,-.05,.05,navy,GLASS);
  for (let z = -.05; z <= .05; z += .01) k.box(x-.036,x-.03,roof-.016,roof-.004,z,z+.001,ivory);
  if (cls !== 4) {
    for (const z of [-.007,.007]) k.box(x-.054,x-.043,roof+.012,roof+.021,z-.004,z+.004,black);
    k.box(.412,.418,deck,.109,-.002,.002,ivory);
    k.box(.405,.423,.103,.105,-.017,.017,ivory);
    k.box(.399,.427,deck,deck+.008,-.013,.013,steel);
    k.box(.411,.419,.109,.114,-.003,.003,[1,.87,.56],LAMP);
  }
  // Two raised, tapered bow crests. The shader fixes them to the surface
  // independently of the hull's draft and suppresses them at anchor.
  for (const s of [-1,1]) {
    const wave = (i: number, edge: number) => {
      const t = i/36, h = Math.sin(t*Math.PI)*(1.2-t);
      const beam = w*Math.min(1, .07+t*1.72);
      return [.458-t*.315, edge===1?.014*h:-.006, s*(beam+edge*.026*h+t*.011)];
    };
    for (let i = 0; i < 36; i++) for (let j = 0; j < 2; j++) {
      k.quad(wave(i,j),wave(i+1,j),wave(i+1,j+1),wave(i,j+1),ivory,FOAM);
    }
  }
}
