/**
 * Làm đẹp bằng WebGL: làm mịn da bằng bộ lọc song phương (giữ nguyên viền mắt, môi, tóc),
 * chỉ áp dụng lên vùng màu da, chạy ở độ phân giải gốc của camera nên ảnh vẫn nét.
 */
const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `
precision highp float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 px;      // kích thước 1 điểm ảnh
uniform float rs;     // hệ số theo độ phân giải
uniform float k;      // độ mạnh 0..1

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float skin(vec3 c) {
  float cb = 128.0 + (-0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b) * 255.0;
  float cr = 128.0 + (0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b) * 255.0;
  float m = smoothstep(70.0, 82.0, cb) * (1.0 - smoothstep(122.0, 134.0, cb))
          * smoothstep(128.0, 138.0, cr) * (1.0 - smoothstep(168.0, 180.0, cr));
  return m * smoothstep(0.10, 0.24, luma(c));
}

void main() {
  vec3 c = texture2D(tex, uv).rgb;
  float m = skin(c) * k;
  if (m < 0.002) { gl_FragColor = vec4(c, 1.0); return; }

  vec3 sum = c;
  float wsum = 1.0;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 0.3927;
    float r = (i < 8 ? 2.2 : 4.6) * rs;
    vec3 s = texture2D(tex, uv + vec2(cos(a), sin(a)) * r * px).rgb;
    vec3 d = s - c;
    float w = exp(-r * r / (22.0 * rs * rs)) * exp(-dot(d, d) / 0.034);
    sum += s * w;
    wsum += w;
  }
  vec3 smooth = sum / wsum;

  vec3 r = mix(c, smooth, clamp(m * 1.0, 0.0, 1.0));
  r += (c - smooth) * (0.14 * m);                 // giữ lại chút chi tiết để da không bị giả
  r = mix(r, r * 1.05 + 0.018, m * 0.8);           // sáng da
  r.r += 0.010 * m; r.b -= 0.007 * m;              // ấm hơn một chút
  float g = luma(r);
  r = mix(vec3(g), r, 1.0 + 0.10 * k);             // màu tươi hơn
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

export type BeautyGL = { draw(video: HTMLVideoElement, level: number): void; dispose(): void };

export function createBeautyGL(canvas: HTMLCanvasElement): BeautyGL | null {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  try {
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    return {
      draw(video, level) {
        const w = Math.min(video.videoWidth || 1280, 1280);
        const h = Math.round(w * ((video.videoHeight || 720) / (video.videoWidth || 1280)));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.viewport(0, 0, w, h);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        gl.uniform1i(u("tex"), 0);
        gl.uniform2f(u("px"), 1 / w, 1 / h);
        gl.uniform1f(u("rs"), Math.max(1, w / 640));
        gl.uniform1f(u("k"), level);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  } catch {
    return null;
  }
}
