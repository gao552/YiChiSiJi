'use strict';
// Shared by the moving meshes and the bottom of the pond. A glint on a
// dorsal fin stays in the same shaft of sunlight as the sand behind it.
Pond.pondLight=`
uniform vec3 frame; // horizontal span, lake expansion, sky crop
float paintedX(float u){return u*(frame.x+frame.y*(1.-u));}
float shafts(float x,float depth,float time){
  float ray=x+.175*depth+.009*sin(18.*x+time*.36)+.004*sin(41.*x-time*.54);
  float d=ray-.696;
  float window=exp(-72.*d*d)+.32*exp(-176.*(ray-.377)*(ray-.377));
  float silk=.50+.22*cos(75.*ray+time*.32)+.16*sin(131.*ray-time*.74)+.12*sin(259.*ray+time*.4);
  return window*silk*(1.-.68*clamp(depth,0.,1.));
}
float caustic(vec2 p,float t){
  vec2 q=p+vec2(.62*sin(p.y*.93+t*.56),.6*cos(p.x*.86-t*.52));
  q+=.29*sin(q.yx*1.7+vec2(1.3,-1.1)*t);
  vec2 b=abs(sin(q+vec2(.31*t,-.18*t))+.47*cos(q.yx*1.62-t*.23));
  float x=min(b.x,b.y)+.085*max(b.x,b.y);
  return .43*exp(-13.*x)+.57*exp(-52.*x*x);
}
`;
