"""The same two drawings as SVG, for the places that ask for a vector: the tab icon, the manifest, the brand page."""
from glass import BACK, FRONT  # noqa: F401  (the curves below are the ones those polygons are made from)
B='M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z'
F='M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z'
T={
 'lente':dict(bg=('#ffffff','#eceef2'),back=('#262932','#3b3e48'),ring=('#1d2028','#393c46'),inner=('#eceef1','#f6f7f9'),edge='#9aa0b0',eo=.42,hi=(.95,.10,.45),glow='#ffcf66',go=.62,sh='#1a1c24',so=.26,lip='#fff3cf'),
 'noche':dict(bg=('#272b34','#08090b'),back=('#ffffff','#c6c8d0'),ring=('#ffffff','#c9ccd4'),inner=('#1a1714','#0e0e11'),edge='#ffffff',eo=.25,hi=(1,.15,.75),glow='#ffae22',go=.95,sh='#000000',so=.55,lip='#fff4d2'),
}
def g(i,a,b,x=(0,0,0,1)): return f'<linearGradient id="{i}" x1="{x[0]}" y1="{x[1]}" x2="{x[2]}" y2="{x[3]}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
def svg(theme,scale=.84,small=False,ground=True,rounded=False,size=1024,view='0 0 100 100'):
    t=T[theme]; sw=6.6 if small else 4.6
    hi=''.join(f'<stop offset="{o}" stop-color="#fff" stop-opacity="{v}"/>' for o,v in zip((0,.5,1),t['hi']))
    d=(g('bg',*t['bg'])+g('bk',*t['back'])+g('rg',*t['ring'])+g('in',*t['inner'])
       +'<linearGradient id="gold" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#f5d57f"/><stop offset=".48" stop-color="#ddab3d"/><stop offset="1" stop-color="#b27e1b"/></linearGradient>'
       +f'<linearGradient id="hi" gradientUnits="userSpaceOnUse" x1="0" y1="34" x2="0" y2="88">{hi}</linearGradient><linearGradient id="hb" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="62">{hi}</linearGradient>'
       +f'<clipPath id="cb"><path d="{B}"/></clipPath><clipPath id="cf"><path d="{F}"/></clipPath>'
       +f'<filter id="sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="1.9" stdDeviation="2" flood-color="{t["sh"]}" flood-opacity="{t["so"]}"/></filter>'
       +'<filter id="b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.5"/></filter><filter id="b4" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.6"/></filter>'
       +f'<mask id="lip" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="{F}" fill="none" stroke="#fff" stroke-width="{sw-.35}" stroke-linejoin="round"/><path d="{F}" fill="none" stroke="#000" stroke-width="{sw-1.15}" stroke-linejoin="round"/></mask>')
    if small:
        d=(g('bg',*t['bg'])+g('bk',*t['back'])+g('rg',*t['ring'])+f'<clipPath id="cb"><path d="{B}"/></clipPath>')
        body=(f'<path d="{B}" fill="url(#bk)"/><path d="{F}" fill="{t["inner"][1]}"/>'
              f'<path d="{F}" fill="{"#e6b243" if theme=="lente" else "#ffc94f"}" clip-path="url(#cb)"/>'
              f'<path d="{F}" fill="none" stroke="url(#rg)" stroke-width="{sw}" stroke-linejoin="round"/>')
    else:
        body=(f'<path d="{B}" fill="url(#bk)" filter="url(#sh)"/>'
              f'<g clip-path="url(#cb)"><path d="{B}" fill="none" stroke="{t["edge"]}" stroke-opacity="{t["eo"]}" stroke-width="4" filter="url(#b1)"/><path d="{B}" fill="none" stroke="url(#hb)" stroke-width="1.1"/></g>'
              f'<path d="{F}" fill="url(#in)"/><g clip-path="url(#cf)"><path d="{B}" fill="{t["glow"]}" fill-opacity="{t["go"]}" filter="url(#b4)"/></g>'
              f'<path d="{F}" fill="url(#gold)" clip-path="url(#cb)"/><path d="{F}" fill="{"#ffd573" if theme=="lente" else "#ffdf8c"}" fill-opacity="{.34 if theme=="lente" else .62}" clip-path="url(#cb)"/>'
              f'<g clip-path="url(#cf)"><g clip-path="url(#cb)"><path d="{B}" fill="none" stroke="{t["lip"]}" stroke-width="1.3" stroke-opacity=".9"/></g></g>'
              f'<path d="{F}" fill="none" stroke="url(#rg)" stroke-width="{sw}" stroke-linejoin="round" filter="url(#sh)"/>'
              f'<rect width="100" height="100" fill="url(#hi)" mask="url(#lip)"/>')
    rect=f'<rect width="100" height="100"{" rx=\"22.37\"" if rounded else ""} fill="url(#bg)"/>' if ground else ''
    wh=f' width="{size}" height="{size}"' if size else ''
    return f'<svg{wh} viewBox="{view}" xmlns="http://www.w3.org/2000/svg"><defs>{d}</defs>{rect}<g transform="translate(50 50) scale({scale}) translate(-50 -50)">{body}</g></svg>\n'
