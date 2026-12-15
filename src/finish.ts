import * as T from 'three'

// Screen-space highlight diffusion and a gentle contrast curve. Input colors are display-referred.
export function finishingPass(renderer: T.WebGLRenderer, night: T.IUniform<number>) {
  const size = new T.Vector2()
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const image = new T.WebGLRenderTarget(1, 1, {
    samples: Math.min(4, renderer.capabilities.maxSamples),
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const material = new T.ShaderMaterial({
    uniforms: { picture: { value: image.texture }, night },
    vertexShader: `
      varying vec2 tc;
      void main(){ tc=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      uniform sampler2D picture;
      uniform float night;
      varying vec2 tc;
      void main() {
        vec3 c=textureLod(picture,tc,0.).rgb;
        vec3 near=textureLod(picture,tc,1.25).rgb;
        vec3 medium=textureLod(picture,tc,2.8).rgb;
        vec3 far=textureLod(picture,tc,4.4).rgb;
        c=mix(c,near,.11);
        vec3 glow=near*.32+medium*.39+far*.29;
        c+=.14*max(glow-.61,0.)+max(glow-vec3(.098,.117,.19),0.)*night*.89;
        vec3 grade=vec3(1.05,1.035,1.012);
        c*=grade;
        c+=.20*(c*c*(3.-2.*c)-c)*(1.-.76*night);
        float y=dot(c,vec3(.213,.715,.072));
        c=mix(vec3(y),c,1.105);
        c*=1.018-.228*dot(tc-.5,tc-.5);
        gl_FragColor=vec4(c,1.);
      }`,
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  return (world: T.Scene, view: T.Camera) => {
    renderer.getDrawingBufferSize(size)
    image.setSize(size.x, size.y)
    renderer.setRenderTarget(image)
    renderer.render(world, view)
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
  }
}
