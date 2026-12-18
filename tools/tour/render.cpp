#include<bits/stdc++.h>
using namespace std;
struct v {float x,y,z;
 v operator+(v b)const{return {x+b.x,y+b.y,z+b.z};}
 v operator-(v b)const{return {x-b.x,y-b.y,z-b.z};}
 v operator*(float a)const{return {x*a,y*a,z*a};}
 float dot(v b)const{return x*b.x+y*b.y+z*b.z;}
 v cross(v b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
};
struct pixel {unsigned char r,g,b;};
struct rgba {unsigned char r,g,b,a;};
struct vertex{v p,c;};
struct projected{float x,y,z;v light,c;};
struct face {int a,b,c;};
const int S=2048;
float shadow[S*S];
int W,H;
vector<v>P,O;vector<rgba>C;vector<face>F;vector<array<float,4>>Q;float fov;
inline float sat(float a){return min(255.f,max(0.f,a));}
template<bool bake> inline void raster(projected a,projected b,projected c, float*Z,pixel*data){
 int w=bake?S:W,h=bake?S:H;
 float x0=a.x,y0=a.y,X=b.x-a.x,Y=b.y-a.y,U=c.x-a.x,V=c.y-a.y,r=X*V-Y*U;
 if(abs(r)<1e-5f)return;
 int x1=max(0,(int)ceil(min({x0,b.x,c.x}))),y1=max(0,(int)ceil(min({y0,b.y,c.y}))),x2=min(w-1,(int)floor(max({x0,b.x,c.x}))),y2=min(h-1,(int)floor(max({y0,b.y,c.y})));
 if(x2<x1||y2<y1)return;
 float inv=1/r;
 for(int y=y1;y<=y2;y++){
 for(int x=x1;x<=x2;x++){
  float s=((x-x0)*V-(y-y0)*U)*inv,t=((y-y0)*X-(x-x0)*Y)*inv,l=1-s-t;
  if(min(l,min(s,t))<-.00001f)continue;
  float iz=a.z*l+b.z*s+c.z*t;int off=y*w+x;
  if(iz<=Z[off])continue;
  Z[off]=iz;
  if(bake)continue;
  v L=(a.light*l+b.light*s+c.light*t)*(1/iz);
  float k=1;
  int ix=(int)L.x,iy=(int)L.y;
  if(ix>0&&iy>0&&ix<S-1&&iy<S-1){
   int j=ix+iy*S;
   float dx=L.x-ix,dy=L.y-iy;
   float m=L.z+.13;
   k=1-0.39f*((shadow[j]>m)*(1-dx)*(1-dy)+(shadow[j+1]>m)*dx*(1-dy)+(shadow[j+S]>m)*(1-dx)*dy+(shadow[j+S+1]>m)*dx*dy);
  }
  v col=(a.c*l+b.c*s+c.c*t)*(1/iz);
  data[off]={(unsigned char)sat(col.x*k),(unsigned char)sat(col.y*(k*.88f+.12f)),(unsigned char)sat(col.z*(k*.64f+.36f))};
 }
 }
}
v light(v p){return {(p.x+p.y*.68f+32.f)*(S/64.f),(p.z-p.y*.48f+14.f)*(S/56.f),p.y};}
void bakeLight(){
 vector<projected> m;
 for(auto p:P){v q=light(p);m.push_back({q.x,q.y,q.z});}
 for(auto f:F)raster<true>(m[f.a],m[f.b],m[f.c],shadow,NULL);
 FILE*fp=fopen("shadow","wb");
 for(float x:shadow){unsigned short a=round(x*256.f);fwrite(&a,2,1,fp);}
 fclose(fp);
}
void render(int frame,pixel*data){
 auto q=Q[frame];v vec={q[0],q[1],q[2]};
 auto axis=[&](v p){return p+vec.cross(vec.cross(p)+p*q[3])*2;};
 v R=axis({1,0,0}),U=axis({0,1,0}),D=axis({0,0,-1});float g=.5f*H/tan(.5f*fov);
 auto project=[&](vertex a){v d=a.p-O[frame];float iz=1/D.dot(d);return projected{W*.5f-.5f+g*R.dot(d)*iz,H*.5f-.5f-g*U.dot(d)*iz,iz,light(a.p)*iz,a.c*iz};};
 vector<float>Z(W*H,0);vector<projected>m;vector<vertex>vertices;
 for(int i=0;i<P.size();i++){
  rgba c=C[i];vertex a={P[i],{(float)c.r,(float)c.g,(float)c.b}};vertices.push_back(a);m.push_back(project(a));
 }
 for(auto f:F){
  projected a=m[f.a],b=m[f.b],c=m[f.c];
  if(a.z>0&&b.z>0&&c.z>0&&max({a.z,b.z,c.z})<10){raster<false>(a,b,c,Z.data(),data);continue;}
  if(max({a.z,b.z,c.z})<=0)continue;
  vertex t[]={vertices[f.a],vertices[f.b],vertices[f.c],vertices[f.a]};projected u[5];int n=0;
  for(int i=0;i<3;i++){
   vertex v=t[i],w=t[i+1];float d=D.dot(v.p-O[frame])-.1f,e=D.dot(w.p-O[frame])-.1f;
   if(d>=0)u[n++]=project(v);
   if((d>=0)!=(e>=0)){float k=d/(d-e);u[n++]=project({v.p+(w.p-v.p)*k,v.c+(w.c-v.c)*k});}
  }
  for(int i=2;i<n;i++)raster<false>(u[0],u[i-1],u[i],Z.data(),data);
 }
}
int main(int argc,char**argv){
 W=atoi(argv[1]);H=W*9/16;
 FILE*fp=fopen("mesh","rb");int n,m,t;fread(&n,4,1,fp);fread(&m,4,1,fp);fread(&t,4,1,fp);fread(&fov,4,1,fp);
 P.resize(n);C.resize(n);F.resize(m/3);O.resize(t);Q.resize(t);
 fread(P.data(),12,n,fp);fread(C.data(),4,n,fp);fread(F.data(),4,m,fp);fread(O.data(),12,t,fp);fread(Q.data(),16,t,fp);
 fclose(fp);bakeLight();
 #pragma omp parallel for ordered num_threads(5) schedule(dynamic)
 for(int i=atoi(argv[2]);i<atoi(argv[3]);i++){
  vector<pixel>data(W*H);render(i,data.data());
  #pragma omp ordered
  fwrite(data.data(),3,W*H,stdout);
 }
}
