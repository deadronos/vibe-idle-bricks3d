import * as THREE from 'three';

export interface RecordedDrawCall {
  kind: 'drawArrays' | 'drawElements' | 'drawArraysInstanced' | 'drawElementsInstanced';
  mode: number;
  count: number;
  instanceCount: number;
  depthMask: boolean;
  depthTest: boolean;
  blend: boolean;
  programId: number | null;
  viewport: [number, number, number, number];
}

export interface WebGLDriverStats {
  liveBuffers: number;
  liveTextures: number;
  livePrograms: number;
  liveShaders: number;
  liveVertexArrays: number;
  liveFramebuffers: number;
  liveRenderbuffers: number;
  drawCalls: RecordedDrawCall[];
}

const GL_CONSTANTS: Record<string, number> = {
  // Primitive topologies
  POINTS: 0x0000,
  LINES: 0x0001,
  LINE_LOOP: 0x0002,
  LINE_STRIP: 0x0003,
  TRIANGLES: 0x0004,
  TRIANGLE_STRIP: 0x0005,
  TRIANGLE_FAN: 0x0006,

  // Data types
  BYTE: 0x1400,
  UNSIGNED_BYTE: 0x1401,
  SHORT: 0x1402,
  UNSIGNED_SHORT: 0x1403,
  INT: 0x1404,
  UNSIGNED_INT: 0x1405,
  FLOAT: 0x1406,
  HALF_FLOAT: 0x140b,
  UNSIGNED_INT_24_8: 0x84fa,

  // Pixel formats
  DEPTH_COMPONENT: 0x1902,
  ALPHA: 0x1906,
  RGB: 0x1907,
  RGBA: 0x1908,
  RGBA8: 0x8058,
  RGBA16F: 0x881a,
  RGBA32F: 0x8814,
  DEPTH_COMPONENT16: 0x81a5,
  DEPTH_COMPONENT24: 0x81a6,
  DEPTH_STENCIL: 0x84f9,
  DEPTH24_STENCIL8: 0x88f0,

  // Capabilities
  CULL_FACE: 0x0b44,
  DEPTH_TEST: 0x0b71,
  STENCIL_TEST: 0x0b90,
  DITHER: 0x0bd0,
  BLEND: 0x0be2,
  SCISSOR_TEST: 0x0c11,
  POLYGON_OFFSET_FILL: 0x8037,
  SAMPLE_ALPHA_TO_COVERAGE: 0x809e,
  SAMPLE_COVERAGE: 0x80a0,

  // Parameters
  VENDOR: 0x1f00,
  RENDERER: 0x1f01,
  VERSION: 0x1f02,
  SHADING_LANGUAGE_VERSION: 0x8b8c,
  VIEWPORT: 0x0ba2,
  SCISSOR_BOX: 0x0c10,
  MAX_TEXTURE_SIZE: 0x0d33,
  MAX_VIEWPORT_DIMS: 0x0d3a,
  MAX_VERTEX_ATTRIBS: 0x8869,
  MAX_VERTEX_UNIFORM_VECTORS: 0x8dfb,
  MAX_VARYING_VECTORS: 0x8dfc,
  MAX_COMBINED_TEXTURE_IMAGE_UNITS: 0x8b4d,
  MAX_VERTEX_TEXTURE_IMAGE_UNITS: 0x8b4c,
  MAX_TEXTURE_IMAGE_UNITS: 0x8872,
  MAX_FRAGMENT_UNIFORM_VECTORS: 0x8dfd,
  MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
  MAX_RENDERBUFFER_SIZE: 0x84e8,
  MAX_SAMPLES: 0x8d57,
  MAX_COLOR_ATTACHMENTS: 0x8cdf,
  MAX_DRAW_BUFFERS: 0x8824,
  MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84ff,
  UNPACK_ALIGNMENT: 0x0cf5,
  PACK_ALIGNMENT: 0x0d05,

  // Shaders & Programs
  FRAGMENT_SHADER: 0x8b30,
  VERTEX_SHADER: 0x8b31,
  COMPILE_STATUS: 0x8b81,
  LINK_STATUS: 0x8b82,
  VALIDATE_STATUS: 0x8b83,
  ACTIVE_UNIFORMS: 0x8b86,
  ACTIVE_ATTRIBUTES: 0x8b89,
  FLOAT_VEC2: 0x8b50,
  FLOAT_VEC3: 0x8b51,
  FLOAT_VEC4: 0x8b52,
  FLOAT_MAT4: 0x8b5c,

  // Framebuffers
  FRAMEBUFFER: 0x8d40,
  READ_FRAMEBUFFER: 0x8ca8,
  DRAW_FRAMEBUFFER: 0x8ca9,
  FRAMEBUFFER_COMPLETE: 0x8cd5,

  // Buffers & Textures
  ARRAY_BUFFER: 0x8892,
  ELEMENT_ARRAY_BUFFER: 0x8893,
  UNIFORM_BUFFER: 0x8a11,
  TEXTURE_2D: 0x0de1,
  TEXTURE_CUBE_MAP: 0x8513,
  TEXTURE0: 0x84c0,

  // Clear bits
  DEPTH_BUFFER_BIT: 0x00000100,
  STENCIL_BUFFER_BIT: 0x00000400,
  COLOR_BUFFER_BIT: 0x00004000,
};

export interface HeadlessWebGLContextResult {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  getStats: () => WebGLDriverStats;
  clearRecordedDrawCalls: () => void;
}

/**
 * Creates a deterministic, stateful WebGL2RenderingContext driver backed by an HTMLCanvasElement.
 * Allows `THREE.WebGLRenderer` to execute shader compilation, buffer/texture lifecycle,
 * DPR/viewport sizing, draw-state tracking, and draw-call recording inside Vitest/jsdom
 * without external browser downloads.
 */
export function createHeadlessWebGLContext(width = 800, height = 600): HeadlessWebGLContextResult {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: height });
  canvas.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;

  let nextId = 1;
  const buffers = new Set<unknown>();
  const textures = new Set<unknown>();
  const programs = new Set<{ __id: number }>();
  const shaders = new Set<unknown>();
  const vertexArrays = new Set<unknown>();
  const framebuffers = new Set<unknown>();
  const renderbuffers = new Set<unknown>();
  const drawCalls: RecordedDrawCall[] = [];

  let depthMask = true;
  let depthTest = false;
  let blend = false;
  let currentProgramId: number | null = null;
  let viewport: [number, number, number, number] = [0, 0, width, height];
  let scissorBox: [number, number, number, number] = [0, 0, width, height];
  let clearColor: [number, number, number, number] = [0, 0, 0, 1];

  const extensions: Record<string, object> = {
    EXT_color_buffer_float: {},
    EXT_color_buffer_half_float: {},
    OES_texture_float_linear: {},
    OES_texture_half_float_linear: {},
    EXT_texture_filter_anisotropic: {
      TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe,
      MAX_TEXTURE_MAX_ANISOTROPY_EXT: GL_CONSTANTS.MAX_TEXTURE_MAX_ANISOTROPY_EXT,
    },
    KHR_parallel_shader_compile: {
      COMPLETION_STATUS_KHR: 0x91b1,
    },
    WEBGL_lose_context: {
      loseContext: () => undefined,
      restoreContext: () => undefined,
    },
  };

  const recordDraw = (
    kind: RecordedDrawCall['kind'],
    mode: number,
    count: number,
    instanceCount: number
  ) => {
    drawCalls.push({
      kind,
      mode,
      count,
      instanceCount,
      depthMask,
      depthTest,
      blend,
      programId: currentProgramId,
      viewport: [...viewport] as [number, number, number, number],
    });
  };

  const baseContext: Record<string, unknown> = {
    ...GL_CONSTANTS,
    canvas,
    get drawingBufferWidth() {
      return canvas.width;
    },
    get drawingBufferHeight() {
      return canvas.height;
    },
    getContextAttributes: () => ({
      alpha: true,
      antialias: true,
      depth: true,
      failIfMajorPerformanceCaveat: false,
      powerPreference: 'default',
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      stencil: true,
    }),
    isContextLost: () => false,
    getExtension: (name: string) => extensions[name] ?? null,
    getSupportedExtensions: () => Object.keys(extensions),
    getParameter: (pname: number) => {
      switch (pname) {
        case GL_CONSTANTS.VENDOR:
          return 'Headless';
        case GL_CONSTANTS.RENDERER:
          return 'HeadlessWebGL2';
        case GL_CONSTANTS.VERSION:
          return 'WebGL 2.0 (Headless Driver)';
        case GL_CONSTANTS.SHADING_LANGUAGE_VERSION:
          return 'WebGL GLSL ES 3.00';
        case GL_CONSTANTS.VIEWPORT:
          return new Int32Array(viewport);
        case GL_CONSTANTS.SCISSOR_BOX:
          return new Int32Array(scissorBox);
        case GL_CONSTANTS.MAX_TEXTURE_SIZE:
        case GL_CONSTANTS.MAX_CUBE_MAP_TEXTURE_SIZE:
        case GL_CONSTANTS.MAX_RENDERBUFFER_SIZE:
          return 4096;
        case GL_CONSTANTS.MAX_VIEWPORT_DIMS:
          return new Int32Array([4096, 4096]);
        case GL_CONSTANTS.MAX_VERTEX_ATTRIBS:
        case GL_CONSTANTS.MAX_TEXTURE_IMAGE_UNITS:
        case GL_CONSTANTS.MAX_VERTEX_TEXTURE_IMAGE_UNITS:
          return 16;
        case GL_CONSTANTS.MAX_COMBINED_TEXTURE_IMAGE_UNITS:
          return 32;
        case GL_CONSTANTS.MAX_VERTEX_UNIFORM_VECTORS:
        case GL_CONSTANTS.MAX_FRAGMENT_UNIFORM_VECTORS:
        case GL_CONSTANTS.MAX_VARYING_VECTORS:
          return 1024;
        case GL_CONSTANTS.MAX_SAMPLES:
        case GL_CONSTANTS.MAX_COLOR_ATTACHMENTS:
        case GL_CONSTANTS.MAX_DRAW_BUFFERS:
          return 4;
        case GL_CONSTANTS.MAX_TEXTURE_MAX_ANISOTROPY_EXT:
          return 16;
        default:
          return 0;
      }
    },
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    getError: () => 0,

    // Capabilities & state
    enable: (cap: number) => {
      if (cap === GL_CONSTANTS.DEPTH_TEST) depthTest = true;
      if (cap === GL_CONSTANTS.BLEND) blend = true;
    },
    disable: (cap: number) => {
      if (cap === GL_CONSTANTS.DEPTH_TEST) depthTest = false;
      if (cap === GL_CONSTANTS.BLEND) blend = false;
    },
    isEnabled: (cap: number) => {
      if (cap === GL_CONSTANTS.DEPTH_TEST) return depthTest;
      if (cap === GL_CONSTANTS.BLEND) return blend;
      return false;
    },
    depthMask: (flag: boolean) => {
      depthMask = Boolean(flag);
    },
    viewport: (x: number, y: number, w: number, h: number) => {
      viewport = [x, y, w, h];
    },
    scissor: (x: number, y: number, w: number, h: number) => {
      scissorBox = [x, y, w, h];
    },
    clearColor: (r: number, g: number, b: number, a: number) => {
      clearColor = [r, g, b, a];
    },

    // Shaders & Programs
    createShader: () => {
      const s = { __id: nextId++ };
      shaders.add(s);
      return s;
    },
    deleteShader: (s: unknown) => {
      shaders.delete(s);
    },
    getShaderParameter: (_s: unknown, pname: number) =>
      pname === GL_CONSTANTS.COMPILE_STATUS ? true : 0,
    getShaderInfoLog: () => '',
    createProgram: () => {
      const p = { __id: nextId++ };
      programs.add(p);
      return p;
    },
    deleteProgram: (p: { __id: number } | null) => {
      if (p) programs.delete(p);
    },
    useProgram: (p: { __id: number } | null) => {
      currentProgramId = p ? p.__id : null;
    },
    getProgramParameter: (_p: unknown, pname: number) => {
      if (pname === GL_CONSTANTS.LINK_STATUS || pname === GL_CONSTANTS.VALIDATE_STATUS) return true;
      return 0;
    },
    getProgramInfoLog: () => '',
    getUniformLocation: () => ({ __id: nextId++ }),
    getAttribLocation: (_p: unknown, name: string) => (name === 'position' ? 0 : 1),
    getUniformBlockIndex: () => 0,

    // Buffers
    createBuffer: () => {
      const b = { __id: nextId++ };
      buffers.add(b);
      return b;
    },
    deleteBuffer: (b: unknown) => {
      buffers.delete(b);
    },

    // VAOs
    createVertexArray: () => {
      const v = { __id: nextId++ };
      vertexArrays.add(v);
      return v;
    },
    deleteVertexArray: (v: unknown) => {
      vertexArrays.delete(v);
    },

    // Textures
    createTexture: () => {
      const t = { __id: nextId++ };
      textures.add(t);
      return t;
    },
    deleteTexture: (t: unknown) => {
      textures.delete(t);
    },

    // Framebuffers & Renderbuffers
    createFramebuffer: () => {
      const f = { __id: nextId++ };
      framebuffers.add(f);
      return f;
    },
    deleteFramebuffer: (f: unknown) => {
      framebuffers.delete(f);
    },
    checkFramebufferStatus: () => GL_CONSTANTS.FRAMEBUFFER_COMPLETE,
    createRenderbuffer: () => {
      const r = { __id: nextId++ };
      renderbuffers.add(r);
      return r;
    },
    deleteRenderbuffer: (r: unknown) => {
      renderbuffers.delete(r);
    },

    // Draw calls
    drawArrays: (mode: number, _first: number, count: number) => {
      recordDraw('drawArrays', mode, count, 1);
    },
    drawElements: (mode: number, count: number) => {
      recordDraw('drawElements', mode, count, 1);
    },
    drawArraysInstanced: (mode: number, _first: number, count: number, instanceCount: number) => {
      recordDraw('drawArraysInstanced', mode, count, instanceCount);
    },
    drawElementsInstanced: (
      mode: number,
      count: number,
      _type: number,
      _offset: number,
      instanceCount: number
    ) => {
      recordDraw('drawElementsInstanced', mode, count, instanceCount);
    },

    // Deterministic pixel readback based on clear color + recorded draw state
    readPixels: (
      _x: number,
      _y: number,
      w: number,
      h: number,
      _format: number,
      _type: number,
      pixels: ArrayBufferView | null
    ) => {
      if (!pixels || !(pixels instanceof Uint8Array)) return;
      const r = Math.round(clearColor[0] * 255) & 0xff;
      const g = Math.round(clearColor[1] * 255) & 0xff;
      const b = Math.round(clearColor[2] * 255) & 0xff;
      const a = Math.round(clearColor[3] * 255) & 0xff;
      const drawSig = drawCalls.length & 0xff;
      const total = Math.min(pixels.length, w * h * 4);
      for (let i = 0; i < total; i += 4) {
        pixels[i] = (r + drawSig) & 0xff;
        pixels[i + 1] = g;
        pixels[i + 2] = b;
        pixels[i + 3] = a;
      }
    },
  };

  const gl = new Proxy(baseContext, {
    get(target, prop) {
      if (prop in target) {
        return target[prop as string];
      }
      return () => undefined;
    },
  }) as unknown as WebGL2RenderingContext;

  const origGetContext = canvas.getContext.bind(canvas);
  canvas.getContext = ((contextId: string, ...args: unknown[]) => {
    if (contextId === 'webgl2' || contextId === 'webgl' || contextId === 'experimental-webgl') {
      return gl;
    }
    return origGetContext(contextId as '2d', ...(args as []));
  }) as typeof canvas.getContext;

  return {
    canvas,
    gl,
    getStats: () => ({
      liveBuffers: buffers.size,
      liveTextures: textures.size,
      livePrograms: programs.size,
      liveShaders: shaders.size,
      liveVertexArrays: vertexArrays.size,
      liveFramebuffers: framebuffers.size,
      liveRenderbuffers: renderbuffers.size,
      drawCalls: [...drawCalls],
    }),
    clearRecordedDrawCalls: () => {
      drawCalls.length = 0;
    },
  };
}

/**
 * Creates a `THREE.WebGLRenderer` bound to a headless WebGL2 context driver.
 */
export function createHeadlessRenderer(width = 800, height = 600) {
  const ctx = createHeadlessWebGLContext(width, height);
  const renderer = new THREE.WebGLRenderer({
    canvas: ctx.canvas,
    context: ctx.gl,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height, false);
  return {
    ...ctx,
    renderer,
  };
}
