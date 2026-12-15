uniform bool surfaceReady,streetReady;
uniform float streetGrid;
uniform sampler2D facade, streetFronts, wallMaterials, neighborhood;

// Differentiate before wrapping, so every repeat uses the same mip level.
vec3 panel(sampler2D atlas,vec2 cell,vec2 uv){
  return textureGrad(atlas,.5*cell+.005+.49*fract(uv),.49*dFdx(uv),.49*dFdy(uv)).rgb;
}
uniform samplerCube cityEnvironment;

// GGX normal distribution, Smith visibility and Schlick Fresnel. Decode probe
// colors before mixing radiance, then return to the scene's display space.
vec3 specularSurface(vec3 n,vec3 view,vec3 f0,float roughness) {
  vec3 h=normalize(view+sun);
  float nv=max(dot(n,view),.001),nl=sat(dot(n,sun)),nh=sat(dot(n,h));
  float a=roughness*roughness,a2=a*a;
  float d=nh*nh*(a2-1.)+1.;
  float distribution=a2/(3.14159265*d*d);
  float k=(roughness+1.)*(roughness+1.)*.125;
  float visibility=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
  vec3 F=f0+(1.-f0)*pow(1.-sat(dot(view,h)),5.);
  vec3 sunSpec=F*distribution*visibility*nl*diffuseLight*shadow(world+n*.92);
  vec3 reflected=textureLod(cityEnvironment,reflect(-view,n),roughness*5.).rgb;
  vec3 fresnel=f0+(max(vec3(1.-roughness),f0)-f0)*pow(1.-sat(nv),5.);
  vec3 radiance=reflected*reflected*fresnel+min(sunSpec,vec3(1.8));
  return sqrt(max(vec3(0.),radiance));
}
vec3 windowEmission(float pick,float vertical,float distant,float mask) {
  float lamp=smoothstep(.64,.78,pick)*step(.16,vertical);
  lamp=mix(lamp,.24,distant*.62);
  return mix(vec3(1.,.65,.275),vec3(.77,.9,1.),step(.83,vertical))*lamp*night*mask*.97;
}
varying vec2 coord;
varying vec3 info;

vec3 wall(vec3 n, float type, float seed){
  bool apt=type==1., glass=type==2. || type==6. || type==15. || type==16. || type==22.;
  vec2 st=fract(coord);
  vec2 edge=.5-abs(st-.5);
  vec2 cell=floor(coord);
  float pick=hash(cell+vec2(87.2,331.1)*seed);
  float vertical=hash(vec2(cell.x,seed));
  vec2 footprint=fwidth(coord);
  float a=clamp(fwidth(coord.x),.002,.38), b=clamp(fwidth(coord.y),.002,.4);
  vec3 paint=mix(vec3(.66,.63,.59),vec3(.945,.925,.87),seed);
  if (apt) paint=mix(vec3(.72,.757,.78),vec3(.995,.98,.93),seed);
  if (type==0. && seed<.26 || type==5.) paint=mix(vec3(.56,.33,.255),vec3(.7,.51,.39),seed);
  if (type==4.) paint=vec3(.72,.59,.49);
  if (type==3.) paint=vec3(.72,.75,.71);
  bool side=apt && (mod(cell.x,7.)==0. || vertical<.14);
  if(side) paint*=mix(vec3(.545,.59,.64),vec3(.96),step(.5,vertical));
  if(apt && (st.y<.045 || coord.y>info.z-1.25)) paint*=.79;
  if(!glass && edge.y<.016)paint*=.84;
  vec3 ray=normalize(world-cameraPosition);
  vec3 ref=reflect(ray,n);
  float gradient=sat(.43+.72*ref.y);
  vec3 pane=mix(vec3(.095,.16,.205),vec3(.55,.689,.77),gradient);
  pane+=vec3(.05,.025,-.014)*(seed-.5)*1.7;
  if(seed<.27)pane*=vec3(.74,1.04,.89);
  if(seed>.82)pane*=vec3(1.17,1.,.93);
  float skyline=noise(vec2(atan(ref.x,ref.z)*37.,seed*283.));
  pane*=.62+.43*smoothstep(.1*skyline-.29,.17*skyline-.27,ref.y);
  pane*=.78+pick*.32;
  if(pick>.84 && st.y>.81-(pick-.84)*2.)pane=mix(pane,paint,.34);
  float frame=glass?.039:apt?.105:.155;
  float fy=glass?.062:apt?.142:.206;
  if(type==3.)fy=.39;
  if(side)frame=.46;
  float windowMask=smoothstep(frame-a*.46,frame+a*.46,edge.x)
                  *smoothstep(fy-b*.46,fy+b*.46,edge.y);
  float bars=glass?1.:.57+.43*smoothstep(.005,a+.023,abs(st.x-.5));
  vec3 frontage=glass?vec3(.295,.36,.395):paint*(.94+.06*vertical);
  float detail=surfaceReady?1.-smoothstep(160.,740.,distance(world,cameraPosition)):0.;
  if((type<4. || type==5.) && !glass && detail>0.){
    bool brick=(type==0. && seed<.26) || type==5.;
    vec2 cellUV=brick ? vec2(0.) : type==3. ? vec2(0.,1.) : apt ? vec2(1.) : vec2(1.,0.);
    vec2 metres=vec2(dot(world.xz,normalize(vec2(n.z,-n.x)+vec2(.00001))),-world.y);
    vec3 surface=panel(wallMaterials,cellUV,metres/(brick?3.:type==3.?2.7:2.1)+seed*39.);
    if(apt)surface=frontage*(.82+.49*surface.g);
    else if(!brick)surface=frontage*(.52+1.88*surface);
    frontage=mix(frontage,surface,detail*(brick?.86:.73));
  }
  vec3 albedo=mix(frontage,pane*bars,windowMask);
  if(apt && !side){
    float rail=1.-smoothstep(.03,.05+b*.21,abs(st.y-.34));
    albedo=mix(albedo,paint*.68,rail*.6);
    if(vertical>.86 && st.x<.38 && st.y<.21)albedo=vec3(.58,.64,.65);
  }
  if(glass) {
    float curtain=sin(coord.y*.37+seed*4.)*.034+sin(world.y*.045)*.028;
    albedo+=curtain+gradient*.08;
  }
  if((apt || type==0. || type==2.) && !side && detail>0. && seed>.26){
    bool shop=type==0. && seed<.64;
    vec2 offset=apt?vec2(0.):shop?vec2(1.,0.):glass?vec2(1.):vec2(0.,1.);
    vec2 repeat=apt?vec2(4.,6.):shop?vec2(1.5,2.):glass?vec2(7.,6.):vec2(9.,8.);
    vec3 photo=panel(neighborhood,offset,vec2(coord.x,-coord.y)/repeat);
    if(apt)photo=mix(photo,vec3(dot(photo,vec3(.299,.587,.114))),.62)*1.28;
    albedo=mix(albedo,photo,detail*(.28+.24*seed)*mix(1.,.42,night));
  }
  albedo*=mix(.74,1.,smoothstep(.018,.15,edge.y));
  if(!glass && !side) albedo*=mix(.82,1.,smoothstep(.08,.28,edge.x));
  float distant=smoothstep(.24,1.25,max(footprint.x,footprint.y));
  vec3 average=glass?pane*.76+vec3(.05,.067,.084):mix(paint,vec3(.255,.319,.365),apt?.43:.38);
  albedo=mix(albedo,average*.955,distant*.87);
  float occlusion=.67+.33*smoothstep(0.,min(7.,info.z*.75),coord.y);
  vec3 c=lit(albedo,n,occlusion);
  if(glass){
    // Small differences between panes break up perfectly straight reflections.
    vec3 axis=normalize(vec3(n.z,0.,-n.x)+vec3(.00001));
    vec3 normal=normalize(n+(.014*axis*(vertical-.5)+vec3(0.,.012*(pick-.5),0.))*(1.-distant));
    float roughness=mix(.16,.32,seed)+.18*distant;
    vec3 coat=specularSurface(normal,-ray,vec3(.062,.091,.12),roughness);
    float glassWeight=(.22+.78*windowMask)*(1.-.32*distant);
    c=c*(1.-.31*glassWeight)+coat*glassWeight*1.19;
    if(type==15. && st.y<.12)c+=ambientLight*.36;
    if(type==16.) {
      float zone=mod(floor(coord.y/12.),2.);
      c+=ambientLight*.092*zone;
      if(mod(coord.y,12.)>11.3 || (st.y<.13 && zone>.5)) c*=.55;
    }
  }
  if(type==16.) {
    // The two panels are adjacent in the atlas. Continuous derivatives keep the
    // mip level stable across repeats, while the inset prevents sampler bleed.
    vec2 uv=vec2(coord.x/24.,-coord.y/12.);
    vec2 scale=vec2(.488,.976);
    vec2 tile=vec2(info.z>40. ? .006 : .506,.012)+scale*fract(uv);
    vec3 photo=textureGrad(facade,tile,scale*dFdx(uv),scale*dFdy(uv)).rgb;
    vec3 tint=mix(photo,vec3(dot(photo,vec3(.2126,.7152,.0722))),.32);
    float light=smoothstep(.72,.97,photo.r);
    vec3 wallPhoto=lit(min(tint,vec3(.72)),n,occlusion);
    c=mix(c,wallPhoto,.64*mix(1.,.42,night)) + light*night*vec3(.48,.40,.22);
  }
  if(!glass) {
    float glint=pow(sat(dot(sun,ref)),60.);
    c+=windowMask*(.12*pane*ambientLight+diffuseLight*(glint*.84+.075*gradient));
  }
  if(streetReady && (type==15. || type==20. || type==22. || type>=32.)){
    vec2 uv;
    float slot;
    if(type==20.){
      uv=vec2(coord.x/9.,-coord.y/12.);
      slot=0.;
    } else if(type>=32.){
      uv=vec2(coord.x/1.7,-coord.y/2.);
      slot=type-32.;
    } else if(type==22.){
      uv=vec2(coord.x/3.9,-coord.y/6.);
      slot=3.;
    } else {
      // The curved tower uses short quads. Project in world space to avoid
      // restarting the photograph on each segment.
      vec2 p=world.xz-vec2(526.,-3115.);
      vec2 axis=vec2(.938,-.347);
      float along=dot(n.xz,axis);
      float u=abs(along)>.705?dot(p,vec2(-axis.y,axis.x)):dot(p,axis);
      uv=vec2(u/21.,-coord.y/7.);
      slot=2.;
    }
    vec2 cellOffset=vec2(mod(slot,streetGrid),floor(slot/streetGrid));
    float scale=.98/streetGrid;
    vec2 local=(cellOffset+.01)/streetGrid+scale*fract(uv);
    vec3 photo=textureGrad(streetFronts,local,scale*dFdx(uv),scale*dFdy(uv)).rgb;
    float mixAmount=type==20.?.945:type==15.?.47:type==22.?.83:.75;
    c=mix(c,lit(photo,n,occlusion),mixAmount*mix(1.,.65,night));
    if(type==20.)windowMask=1.-smoothstep(.21,.44,photo.r);
  }
  c+=windowEmission(pick,vertical,distant,bars*windowMask);
  if(type==6.) c+=night*(.38+.24*st.y)*(.54+.46*cos(vec3(0.,2.,4.)+seed*5.));
  return c;
}

void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float kind=floor(info.x+.5), seed=info.y;
  vec3 c;
  if(kind<6.5 || kind==15. || kind==16. || kind==20. || kind==22. || kind>=32.) {
    c=wall(n,kind,seed);
  } else if(kind==7.) {
    float m=floor(fract(seed*23.71)*10.);
    if(info.z>1.5 && m>=4. && m<=6.)m=8.;
    vec3 r=m<.5?vec3(.53,.518,.49):m<1.5?vec3(.69,.68,.65):m<2.5?vec3(.51,.55,.55):
        m<3.5?vec3(.74,.705,.642):m<4.5?vec3(.36,.49,.435):m<5.5?vec3(.265,.418,.36):
        m<6.5?vec3(.47,.345,.316):m<7.5?vec3(.45,.48,.48):m<8.5?vec3(.335,.41,.465):vec3(.65,.69,.725);
    vec2 uv=world.xz+seed*140.;
    float stain=noise(uv*.112)*.13+noise(uv*.41)*.09+noise(uv*.036)*.21;
    float weather=.69+.18*seed+stain+.09*(noise(uv*3.)-.5);
    float closeUp=1.-smoothstep(135.,720.,distance(world,cameraPosition));
    if(surfaceReady && closeUp>0.){
      float wear=panel(wallMaterials,vec2(1.),uv/(3.5+seed*4.)).g;
      weather*=1.+closeUp*.52*(wear-.36);
    }
    c=lit(r*weather,vec3(0.,1.,0.),1.);
  } else if(kind==18.) {
    vec3 mat=info.z>.5 ? mix(vec3(.31,.31,.32),vec3(.615,.29,.185),step(.44,seed)) :
      mix(vec3(.28,.34,.37),vec3(.505,.534,.56),seed);
    vec2 pitch=coord/(info.z>.5 ? vec2(.28,.32):vec2(.55,3.));
    float joint=smoothstep(.02,.14,min(fract(pitch.x),fract(pitch.y)));
    float fade=smoothstep(.31,1.,max(fwidth(pitch.x),fwidth(pitch.y)));
    c=lit(mat*(mix(.72+.28*joint,.94,fade)+.055*noise(coord)),n,1.);
  } else if(kind==19.) {
    c=lit(vec3(.71,.67,.63),n,.92);
  } else if(kind==9.) {
    float lanes=abs(info.z);
    float edge=min(coord.x,lanes-coord.x);
    float dist=abs(fract(coord.x+.5)-.5);
    float aa=max(.006,fwidth(coord.x)*.52);
    float aaY=clamp(fwidth(coord.y),.006,.4);
    float dash=1.-smoothstep(.205-aaY,.205+aaY,abs(fract(coord.y)-.5));
    float line=(1.-smoothstep(.021-aa,.021+aa,dist))*dash;
    float stripe=1.-smoothstep(.021-aa,.021+aa,abs(edge-.07));
    vec3 asphalt=vec3(.281,.295,.312)*(.91+.095*noise(world.xz*1.8)+.08*noise(world.xz*.04));
    float weight=(1.-smoothstep(.08,.46,aa))*smoothstep(.1,.62,seed);
    if(lanes<1.1)weight=0.;
    bool centre=info.z<0. && abs(coord.x-lanes*.5)<.15 && lanes>1.;
    if(centre)line=1.-smoothstep(.027-aa,.027+aa,abs(coord.x-lanes*.5));
    vec3 paint=centre?vec3(.94,.669,.216):vec3(.91,.90,.83);
    float markings=max(line*smoothstep(.11,.18,edge),stripe);
    c=lit(mix(asphalt,paint,markings*weight*.91),vec3(0,1,0),1.);
    c+=night*vec3(.96,.54,.19)*(.19+.6*stripe*weight)*min(1.,lanes*.4);
  } else if(kind==12.) {
    vec3 body=seed<.40?vec3(.9,.914,.91):seed<.7?vec3(.16,.18,.21):
              seed<.78?vec3(.75,.28,.115):vec3(.52,.568,.61);
    if(info.z<.5 && coord.y>.54)body=vec3(.16,.22,.27);
    c=lit(body,n,1.)+night*(seed>.5?vec3(1.,.78,.49):vec3(.95,.155,.03));
  } else if(kind==8. || kind==17.) {
    vec3 view=normalize(cameraPosition-world);
    vec3 metal=vec3(.54,.57,.61);
    c=.32*lit(metal,n,.93)+.72*specularSurface(n,view,metal,.32+.22*seed);
  } else if(kind==14.) {
    c=lit(info.z>3.?vec3(.225,.32,.315):vec3(.57,.50,.41),n,1.);
  } else {
    vec3 albedo=vec3(.53,.509,.48)+seed*.21;
    if(kind==10.) {
      albedo=coord.y>.78 ? vec3(.70) : vec3(.19,.342,.385);
      if(coord.y<.12 || coord.y>.67)albedo*=.62;
    }
    c=lit(albedo,n,1.);
    if(kind==10. && coord.y>.84)c+=night*vec3(.96,.69,.37);
  }
  gl_FragColor=vec4(air(c),1.);
}
