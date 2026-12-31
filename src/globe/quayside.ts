import { Kit } from './hulls';

type RGB = [number,number,number];
const steel: RGB = [.17,.23,.29], dark: RGB = [.021,.044,.068], shell: RGB = [.71,.76,.76];
const orange: RGB = [.87,.26,.034], yellow: RGB = [.87,.5,.055];
const BEAM = 1, WORKLIGHT = 2, BEACON = 3, TROLLEY = 4, CARGO = 5, SHUTTLE = 6, HEADLIGHT = 7;

/** Ship-to-shore gantry, with an articulated boom pivoting above the front bogie.
 * The high-detail version is only drawn at the focused port. */
export function crane(detail: boolean) {
  const k = new Kit();
  const b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    k.box(x0,x1,y0,y1,z0,z1,steel,BEAM);
  const tie = (x: number, z0: number, y0: number, z1: number, y1: number, t: number) =>
    k.quad([x,y0,z0],[x,y0+t,z0],[x,y1+t,z1],[x,y1,z1],steel,BEAM);
  for (const x of [-.042,.042]) {
    for (const z of [-.035,.05]) b(x-.0045,x+.0045,0,.2,z-.0045,z+.0045);
    b(x-.0045,x+.0045,.075,.084,-.035,.05);
    k.box(x-.009,x+.009,0,.008,-.05,.065,dark);
    // Split the beam at the hinge so only the seaward span lifts.
    for (const [a,z] of [[-.215,-.034],[-.034,.13]]) b(x*.4-.003,x*.4+.003,.2,.212,a,z);
    b(x*.45-.003,x*.45+.003,.2,.285,-.037,-.031);
    for (const z of [-.204,-.11,.12]) tie(x*.45,-.034,.284,z,.212,.0025);
    if (!detail) continue;
    tie(x,-.035,.082,.05,.187,.007);
    tie(x,.05,.082,-.035,.187,.007);
    k.box(x-.006,x+.006,.155,.16,-.052,.065,shell);
    for (let i = 0; i < 4; i++) {
      const z = -.047+i*.032;
      k.box(x-.012,x+.012,0,.012,z,z+.016,dark);
      k.box(x-.013,x+.013,.009,.014,z,z+.016,yellow);
    }
    for (const z of [-.035,.05]) k.box(x-.005,x+.005,.019,.042,z-.005,z+.005,shell);
  }
  for (const z of [-.035,.05]) b(-.042,.042,.19,.2,z-.0045,z+.0045);
  for (let i = 0; i < 9; i++) b(-.019,.019,.202,.206,-.208+i*.04,-.205+i*.04);
  b(-.02,.02,.28,.286,-.038,-.03);
  k.box(-.024,.024,.212,.238,.052,.1,steel);
  k.box(-.011,.011,.182,.199,-.12,-.098,steel,TROLLEY);
  for (const x of [-.009,.009]) k.box(x-.001,x+.001,.098,.19,-.11,-.108,dark,TROLLEY);
  k.box(-.024,.024,.088,.1,-.119,-.099,yellow,TROLLEY);
  k.box(-.005,.005,.286,.294,-.038,-.03,orange,BEACON);
  for (const z of [-.205,-.1,.02]) k.box(-.013,.013,.196,.2,z,z+.007,shell,WORKLIGHT);
  if (detail) {
    k.box(-.031,.031,.211,.216,.038,.115,orange);
    k.box(-.024,.024,.238,.242,.05,.102,shell);
    k.box(-.025,.025,.22,.232,.063,.093,dark);
    k.box(.038,.063,.16,.188,-.047,-.012,shell);
    k.box(.04,.064,.17,.184,-.048,-.011,dark);
    k.box(-.019,.019,.199,.213,-.218,-.212,orange);
    k.box(-.004,.004,.213,.221,-.218,-.212,orange,BEACON);
    k.box(-.025,.025,.071,.088,-.119,-.099,orange,CARGO);
  }
  return k;
}

/** One repeated berth module. The shuttle runs between the two crane rails. */
export function apron() {
  const k = new Kit();
  for (const z of [.02,.105]) {
    k.box(-.56,.56,0,.002,z-.005,z+.005,dark);
    k.box(-.56,.56,.002,.003,z-.002,z+.002,steel);
  }
  for (let j = 0; j < 8; j++) {
    const x = -.49+j*.14;
    k.box(x-.015,x+.015,-.029,.004,-.028,-.019,dark);
    k.box(x-.007,x+.007,0,.012,-.015,-.005,steel);
    k.box(x-.01,x+.01,.011,.014,-.017,-.003,yellow);
    k.box(x-.038,x+.038,.001,.002,.06,.062,shell);
  }
  // Yard lamps and their crossbars.
  for (const x of [-.52,.04]) {
    k.box(x-.003,x+.003,0,.17,.132,.138,steel);
    k.box(x-.022,x+.022,.166,.174,.127,.144,dark);
    k.box(x-.018,x+.018,.161,.166,.127,.144,shell,WORKLIGHT);
  }
  // Service tow path and terminal tractor. All its parts share the same phase.
  k.box(-.045,.04,.004,.009,-.01,.01,steel,SHUTTLE);
  for (const x of [-.035,-.024,.015,.029]) k.box(x,x+.007,0,.007,-.011,.011,dark,SHUTTLE);
  k.box(.02,.04,.009,.026,-.009,.009,yellow,SHUTTLE);
  k.box(.021,.041,.018,.024,-.01,.01,dark,SHUTTLE);
  k.box(-.04,.013,.009,.027,-.01,.01,[.01,.24,.31],SHUTTLE);
  k.box(.04,.042,.009,.013,-.009,.009,shell,HEADLIGHT);
  return k;
}
