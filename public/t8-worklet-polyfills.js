// Polyfill minimal UTF-8 TextEncoder/TextDecoder inside AudioWorkletGlobalScope
// MUST be imported BEFORE wasm-bindgen glue (`./wasm/syntec_wasm.js`), because
// ES module static imports are hoisted and wasm-bindgen instantiates
// `new TextDecoder(...)` and `new TextEncoder()` at module evaluation time.

if (typeof globalThis.TextEncoder === "undefined") {
  globalThis.TextEncoder = class TextEncoder {
    encode(str = "") {
      const s = String(str);
      const out = [];
      for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 0x80) {
          out.push(c);
        } else if (c < 0x800) {
          out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
        } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
          const c2 = s.charCodeAt(++i);
          const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
          out.push(
            0xf0 | (cp >> 18),
            0x80 | ((cp >> 12) & 0x3f),
            0x80 | ((cp >> 6) & 0x3f),
            0x80 | (cp & 0x3f)
          );
        } else {
          out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }
      }
      return new Uint8Array(out);
    }

    encodeInto(str, view) {
      const buf = this.encode(str);
      const written = Math.min(buf.length, view.length);
      view.set(buf.subarray(0, written));
      return { read: str.length, written };
    }
  };
}

if (typeof globalThis.TextDecoder === "undefined") {
  globalThis.TextDecoder = class TextDecoder {
    constructor(_label = "utf-8", _options = {}) {}

    decode(bytes) {
      if (bytes == null) return "";
      let u8;
      if (bytes instanceof Uint8Array) {
        u8 = bytes;
      } else if (ArrayBuffer.isView(bytes)) {
        u8 = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      } else {
        u8 = new Uint8Array(bytes);
      }

      let out = "";
      for (let i = 0; i < u8.length; ) {
        const b0 = u8[i++];
        if (b0 < 0x80) {
          out += String.fromCharCode(b0);
        } else if ((b0 & 0xe0) === 0xc0) {
          out += String.fromCharCode(((b0 & 0x1f) << 6) | (u8[i++] & 0x3f));
        } else if ((b0 & 0xf0) === 0xe0) {
          out += String.fromCharCode(
            ((b0 & 0x0f) << 12) | ((u8[i++] & 0x3f) << 6) | (u8[i++] & 0x3f)
          );
        } else {
          const cp =
            ((b0 & 0x07) << 18) |
            ((u8[i++] & 0x3f) << 12) |
            ((u8[i++] & 0x3f) << 6) |
            (u8[i++] & 0x3f);
          const adj = cp - 0x10000;
          out += String.fromCharCode(0xd800 | (adj >> 10), 0xdc00 | (adj & 0x3ff));
        }
      }
      return out;
    }
  };
}
