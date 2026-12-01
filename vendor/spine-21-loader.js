/*
 * Spine 2.1.27 Binary (.skel) Loader for Spine 3.8 WebGL Runtime.
 * Reads official Spine 2.1.27 binary skeleton files directly into Spine 3.8
 * SkeletonData objects so all 2.1.27 assets render natively via spine-webgl 3.8.
 */
(function (global) {
  "use strict";

  class BinReader21 {
    constructor(u8) {
      this.u8 = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8);
      this.view = new DataView(this.u8.buffer, this.u8.byteOffset, this.u8.byteLength);
      this.pos = 0;
    }
    readByte() {
      const v = this.view.getInt8(this.pos);
      this.pos += 1;
      return v;
    }
    readUByte() {
      const v = this.u8[this.pos];
      this.pos += 1;
      return v;
    }
    readBoolean() {
      return this.readUByte() !== 0;
    }
    readShort() {
      const v = this.view.getInt16(this.pos, false);
      this.pos += 2;
      return v;
    }
    readInt32() {
      const v = this.view.getInt32(this.pos, false);
      this.pos += 4;
      return v;
    }
    readFloat() {
      const v = this.view.getFloat32(this.pos, false);
      this.pos += 4;
      return v;
    }
    readInt(optimizePositive) {
      let b = this.readUByte();
      let result = b & 0x7f;
      if (b & 0x80) {
        b = this.readUByte();
        result |= (b & 0x7f) << 7;
        if (b & 0x80) {
          b = this.readUByte();
          result |= (b & 0x7f) << 14;
          if (b & 0x80) {
            b = this.readUByte();
            result |= (b & 0x7f) << 21;
            if (b & 0x80) {
              b = this.readUByte();
              result |= (b & 0x7f) << 28;
            }
          }
        }
      }
      return optimizePositive ? result : (result >>> 1) ^ -(result & 1);
    }
    readString() {
      let charCount = this.readInt(true);
      if (charCount === 0) return null;
      if (charCount === 1) return "";
      charCount--;
      const start = this.pos;
      const end = start + charCount;
      this.pos = end;
      if (typeof TextDecoder !== "undefined") {
        if (!BinReader21._dec) BinReader21._dec = new TextDecoder("utf-8");
        return BinReader21._dec.decode(this.u8.subarray(start, end));
      }
      let out = "";
      for (let i = start; i < end; i++) out += String.fromCharCode(this.u8[i]);
      return out;
    }
  }

  function createFlipTimeline(S, isX, frameCount) {
    const tl = {
      boneIndex: 0,
      frames: S.Utils.newFloatArray(frameCount * 2),
      getPropertyId() {
        return ((isX ? 20 : 21) << 24) + this.boneIndex;
      },
      getFrameCount() {
        return this.frames.length >> 1;
      },
      setFrame(frameIndex, time, flip) {
        const i = frameIndex * 2;
        this.frames[i] = time;
        this.frames[i + 1] = flip ? 1 : 0;
      },
      apply(skeleton, lastTime, time, events, alpha, blend, direction) {
        const bone = skeleton.bones[this.boneIndex];
        if (!bone || !bone.active) return;
        const frames = this.frames;
        let flip;
        if (time < frames[0]) {
          if (blend === S.MixBlend.setup) {
            if (isX) bone.scaleX = bone.data.scaleX;
            else bone.scaleY = bone.data.scaleY;
          }
          return;
        }
        let frameIndex;
        if (time >= frames[frames.length - 2]) {
          frameIndex = frames.length - 2;
        } else {
          frameIndex = S.Animation.binarySearch(frames, time, 2) - 2;
        }
        flip = frames[frameIndex + 1] !== 0;
        if (isX) {
          const mag = Math.abs(bone.scaleX);
          bone.scaleX = flip ? -mag : mag;
        } else {
          const mag = Math.abs(bone.scaleY);
          bone.scaleY = flip ? -mag : mag;
        }
      },
    };
    return tl;
  }

  function readFloatArray(r, scale) {
    const n = r.readInt(true);
    const arr = new Float32Array(n);
    if (scale === 1) {
      for (let i = 0; i < n; i++) arr[i] = r.readFloat();
    } else {
      for (let i = 0; i < n; i++) arr[i] = r.readFloat() * scale;
    }
    return arr;
  }

  function readShortArray(r) {
    const n = r.readInt(true);
    const arr = new Array(n);
    for (let i = 0; i < n; i++) arr[i] = r.readShort();
    return arr;
  }

  function readIntArray(r) {
    const n = r.readInt(true);
    const arr = new Array(n);
    for (let i = 0; i < n; i++) arr[i] = r.readInt(true);
    return arr;
  }

  function readCurve(r, frameIndex, timeline) {
    const curveType = r.readUByte();
    if (curveType === 1) {
      timeline.setStepped(frameIndex);
    } else if (curveType === 2) {
      const cx1 = r.readFloat();
      const cy1 = r.readFloat();
      const cx2 = r.readFloat();
      const cy2 = r.readFloat();
      timeline.setCurve(frameIndex, cx1, cy1, cx2, cy2);
    }
  }

  function readSkeletonData21(S, attachmentLoader, binary, scale) {
    scale = scale || 1;
    const r = new BinReader21(binary);
    const sd = new S.SkeletonData();

    sd.hash = r.readString() || null;
    sd.version = r.readString() || "2.1.27";
    sd.width = r.readFloat();
    sd.height = r.readFloat();
    const nonessential = r.readBoolean();
    if (nonessential) {
      sd.imagesPath = r.readString() || null;
    }

    // Bones
    const boneCount = r.readInt(true);
    for (let i = 0; i < boneCount; i++) {
      const name = r.readString();
      const parentIndex = r.readInt(true) - 1;
      const parent = parentIndex === -1 ? null : sd.bones[parentIndex];
      const b = new S.BoneData(i, name, parent);
      b.x = r.readFloat() * scale;
      b.y = r.readFloat() * scale;
      b.scaleX = r.readFloat();
      b.scaleY = r.readFloat();
      b.rotation = r.readFloat();
      b.length = r.readFloat() * scale;
      const flipX = r.readBoolean();
      const flipY = r.readBoolean();
      if (flipX) b.scaleX = -Math.abs(b.scaleX);
      if (flipY) b.scaleY = -Math.abs(b.scaleY);
      const inheritScale = r.readBoolean();
      const inheritRotation = r.readBoolean();
      if (inheritRotation && inheritScale) b.transformMode = S.TransformMode.Normal;
      else if (!inheritRotation && inheritScale) b.transformMode = S.TransformMode.NoRotationOrReflection;
      else if (inheritRotation && !inheritScale) b.transformMode = S.TransformMode.NoScale;
      else b.transformMode = S.TransformMode.OnlyTranslation;
      if (nonessential) S.Color.rgba8888ToColor(b.color, r.readInt32());
      sd.bones.push(b);
    }

    // IK constraints
    const ikCount = r.readInt(true);
    for (let i = 0; i < ikCount; i++) {
      const ik = new S.IkConstraintData(r.readString());
      ik.order = i;
      const nBones = r.readInt(true);
      for (let ii = 0; ii < nBones; ii++) {
        ik.bones.push(sd.bones[r.readInt(true)]);
      }
      ik.target = sd.bones[r.readInt(true)];
      ik.mix = r.readFloat();
      ik.bendDirection = r.readByte();
      sd.ikConstraints.push(ik);
    }

    // Slots
    const blendModes = [
      S.BlendMode.Normal,
      S.BlendMode.Additive,
      S.BlendMode.Multiply,
      S.BlendMode.Screen,
    ];
    const slotCount = r.readInt(true);
    for (let i = 0; i < slotCount; i++) {
      const slotName = r.readString();
      const boneData = sd.bones[r.readInt(true)];
      const slot = new S.SlotData(i, slotName, boneData);
      S.Color.rgba8888ToColor(slot.color, r.readInt32());
      slot.attachmentName = r.readString();
      const bmIdx = r.readInt(true);
      slot.blendMode = blendModes[bmIdx] !== undefined ? blendModes[bmIdx] : S.BlendMode.Normal;
      sd.slots.push(slot);
    }

    function readAttachment(skin, attachmentName) {
      let name = r.readString();
      if (name === null) name = attachmentName;
      const type = r.readUByte();
      if (type === 0) {
        // Region
        let path = r.readString();
        if (path === null) path = name;
        const x = r.readFloat() * scale;
        const y = r.readFloat() * scale;
        const sx = r.readFloat();
        const sy = r.readFloat();
        const rot = r.readFloat();
        const w = r.readFloat() * scale;
        const h = r.readFloat() * scale;
        const color = r.readInt32();
        const region = attachmentLoader.newRegionAttachment(skin, name, path);
        if (!region) return null;
        region.path = path;
        region.x = x;
        region.y = y;
        region.scaleX = sx;
        region.scaleY = sy;
        region.rotation = rot;
        region.width = w;
        region.height = h;
        S.Color.rgba8888ToColor(region.color, color);
        region.updateOffset();
        return region;
      } else if (type === 1) {
        // BoundingBox
        const verts = readFloatArray(r, scale);
        const box = attachmentLoader.newBoundingBoxAttachment(skin, name);
        if (!box) return null;
        box.worldVerticesLength = verts.length;
        box.vertices = verts;
        box.bones = null;
        return box;
      } else if (type === 2) {
        // Mesh
        let path = r.readString();
        if (path === null) path = name;
        const uvs = readFloatArray(r, 1);
        const triangles = readShortArray(r);
        const vertices = readFloatArray(r, scale);
        const color = r.readInt32();
        const hullLength = r.readInt(true) * 2;
        let edges = null, w = 0, h = 0;
        if (nonessential) {
          edges = readIntArray(r);
          w = r.readFloat() * scale;
          h = r.readFloat() * scale;
        }
        const mesh = attachmentLoader.newMeshAttachment(skin, name, path);
        if (!mesh) return null;
        mesh.path = path;
        S.Color.rgba8888ToColor(mesh.color, color);
        mesh.bones = null;
        mesh.vertices = vertices;
        mesh.worldVerticesLength = vertices.length;
        mesh.triangles = triangles;
        mesh.regionUVs = uvs;
        mesh.updateUVs();
        mesh.hullLength = hullLength;
        if (nonessential) {
          mesh.edges = edges;
          mesh.width = w;
          mesh.height = h;
        }
        return mesh;
      } else if (type === 3) {
        // SkinnedMesh -> Spine 3.8 weighted MeshAttachment
        let path = r.readString();
        if (path === null) path = name;
        const uvs = readFloatArray(r, 1);
        const triangles = readShortArray(r);
        const vertexCount = r.readInt(true);
        const weights = [];
        const bones = [];
        for (let i = 0; i < vertexCount; i++) {
          const bc = r.readFloat() | 0;
          bones.push(bc);
          for (let nn = i + bc * 4; i < nn; i += 4) {
            bones.push(r.readFloat() | 0);
            weights.push(r.readFloat() * scale);
            weights.push(r.readFloat() * scale);
            weights.push(r.readFloat());
          }
        }
        const color = r.readInt32();
        const hullLength = r.readInt(true) * 2;
        let edges = null, w = 0, h = 0;
        if (nonessential) {
          edges = readIntArray(r);
          w = r.readFloat() * scale;
          h = r.readFloat() * scale;
        }
        const mesh = attachmentLoader.newMeshAttachment(skin, name, path);
        if (!mesh) return null;
        mesh.path = path;
        S.Color.rgba8888ToColor(mesh.color, color);
        mesh.bones = bones;
        mesh.vertices = S.Utils.toFloatArray(weights);
        mesh.worldVerticesLength = uvs.length;
        mesh.triangles = triangles;
        mesh.regionUVs = uvs;
        mesh.updateUVs();
        mesh.hullLength = hullLength;
        if (nonessential) {
          mesh.edges = edges;
          mesh.width = w;
          mesh.height = h;
        }
        return mesh;
      }
      throw new Error("Unknown Spine 2.1 attachment type: " + type);
    }

    function readSkin(skinName) {
      const sc = r.readInt(true);
      if (sc === 0) return null;
      const skin = new S.Skin(skinName);
      for (let i = 0; i < sc; i++) {
        const slotIndex = r.readInt(true);
        const nn = r.readInt(true);
        for (let ii = 0; ii < nn; ii++) {
          const name = r.readString();
          const att = readAttachment(skin, name);
          if (att) skin.setAttachment(slotIndex, name, att);
        }
      }
      return skin;
    }

    // Default skin
    const defaultSkin = readSkin("default");
    if (defaultSkin) {
      sd.defaultSkin = defaultSkin;
      sd.skins.push(defaultSkin);
    }
    // Other skins
    const skinCount = r.readInt(true);
    for (let i = 0; i < skinCount; i++) {
      const sname = r.readString();
      const sk = readSkin(sname);
      sd.skins.push(sk || new S.Skin(sname));
    }

    // Events
    const eventCount = r.readInt(true);
    for (let i = 0; i < eventCount; i++) {
      const ev = new S.EventData(r.readString());
      ev.intValue = r.readInt(false);
      ev.floatValue = r.readFloat();
      ev.stringValue = r.readString();
      sd.events.push(ev);
    }

    // Animations
    const animCount = r.readInt(true);
    const tempColor = new S.Color();
    for (let a = 0; a < animCount; a++) {
      const animName = r.readString();
      const timelines = [];
      const flipTimelines = [];
      let duration = 0;

      // Slot timelines
      const nSlotTl = r.readInt(true);
      for (let i = 0; i < nSlotTl; i++) {
        const slotIndex = r.readInt(true);
        const nn = r.readInt(true);
        for (let ii = 0; ii < nn; ii++) {
          const tlType = r.readUByte();
          const fc = r.readInt(true);
          if (tlType === 4) {
            // Color
            const tl = new S.ColorTimeline(fc);
            tl.slotIndex = slotIndex;
            for (let fi = 0; fi < fc; fi++) {
              const t = r.readFloat();
              S.Color.rgba8888ToColor(tempColor, r.readInt32());
              tl.setFrame(fi, t, tempColor.r, tempColor.g, tempColor.b, tempColor.a);
              if (fi < fc - 1) readCurve(r, fi, tl);
            }
            timelines.push(tl);
            duration = Math.max(duration, tl.frames[(fc - 1) * S.ColorTimeline.ENTRIES]);
          } else if (tlType === 3) {
            // Attachment
            const tl = new S.AttachmentTimeline(fc);
            tl.slotIndex = slotIndex;
            for (let fi = 0; fi < fc; fi++) {
              tl.setFrame(fi, r.readFloat(), r.readString());
            }
            timelines.push(tl);
            duration = Math.max(duration, tl.frames[fc - 1]);
          } else {
            throw new Error("Unknown Spine 2.1 slot timeline type: " + tlType);
          }
        }
      }

      // Bone timelines
      const nBoneTl = r.readInt(true);
      for (let i = 0; i < nBoneTl; i++) {
        const boneIndex = r.readInt(true);
        const nn = r.readInt(true);
        for (let ii = 0; ii < nn; ii++) {
          const tlType = r.readUByte();
          const fc = r.readInt(true);
          if (tlType === 1) {
            // Rotate
            const tl = new S.RotateTimeline(fc);
            tl.boneIndex = boneIndex;
            for (let fi = 0; fi < fc; fi++) {
              tl.setFrame(fi, r.readFloat(), r.readFloat());
              if (fi < fc - 1) readCurve(r, fi, tl);
            }
            timelines.push(tl);
            duration = Math.max(duration, tl.frames[(fc - 1) * S.RotateTimeline.ENTRIES]);
          } else if (tlType === 0 || tlType === 2) {
            // Scale (0) or Translate (2)
            const isScale = tlType === 0;
            const tl = isScale ? new S.ScaleTimeline(fc) : new S.TranslateTimeline(fc);
            const ts = isScale ? 1 : scale;
            tl.boneIndex = boneIndex;
            for (let fi = 0; fi < fc; fi++) {
              tl.setFrame(fi, r.readFloat(), r.readFloat() * ts, r.readFloat() * ts);
              if (fi < fc - 1) readCurve(r, fi, tl);
            }
            timelines.push(tl);
            duration = Math.max(duration, tl.frames[(fc - 1) * S.TranslateTimeline.ENTRIES]);
          } else if (tlType === 5 || tlType === 6) {
            // FlipX (5) / FlipY (6) — apply after scale timelines
            const tl = createFlipTimeline(S, tlType === 5, fc);
            tl.boneIndex = boneIndex;
            for (let fi = 0; fi < fc; fi++) {
              tl.setFrame(fi, r.readFloat(), r.readBoolean());
            }
            flipTimelines.push(tl);
            duration = Math.max(duration, tl.frames[(fc - 1) * 2]);
          } else {
            throw new Error("Unknown Spine 2.1 bone timeline type: " + tlType);
          }
        }
      }

      // Append flip timelines after bone scale timelines so flips override sign
      for (let i = 0; i < flipTimelines.length; i++) timelines.push(flipTimelines[i]);

      // IK timelines
      const nIkTl = r.readInt(true);
      for (let i = 0; i < nIkTl; i++) {
        const ikIdx = r.readInt(true);
        const fc = r.readInt(true);
        const tl = new S.IkConstraintTimeline(fc);
        tl.ikConstraintIndex = ikIdx;
        for (let fi = 0; fi < fc; fi++) {
          tl.setFrame(fi, r.readFloat(), r.readFloat(), 0, r.readByte(), false, false);
          if (fi < fc - 1) readCurve(r, fi, tl);
        }
        timelines.push(tl);
        duration = Math.max(duration, tl.frames[(fc - 1) * S.IkConstraintTimeline.ENTRIES]);
      }

      // FFD (Deform) timelines
      const nFfd = r.readInt(true);
      for (let i = 0; i < nFfd; i++) {
        const skin = sd.skins[r.readInt(true)];
        const nn = r.readInt(true);
        for (let ii = 0; ii < nn; ii++) {
          const slotIndex = r.readInt(true);
          const nnn = r.readInt(true);
          for (let iii = 0; iii < nnn; iii++) {
            const attName = r.readString();
            const att = skin ? skin.getAttachment(slotIndex, attName) : null;
            const fc = r.readInt(true);
            const weighted = att && att.bones != null;
            const origVerts = att ? att.vertices : null;
            const deformLen = att ? (weighted ? (origVerts.length / 3) * 2 : origVerts.length) : 0;
            const tl = att ? new S.DeformTimeline(fc) : null;
            if (tl) {
              tl.slotIndex = slotIndex;
              tl.attachment = att;
            }
            for (let fi = 0; fi < fc; fi++) {
              const t = r.readFloat();
              const end = r.readInt(true);
              let verts;
              if (end === 0) {
                verts = att ? (weighted ? S.Utils.newFloatArray(deformLen) : origVerts) : null;
              } else {
                const start = r.readInt(true);
                verts = att ? S.Utils.newFloatArray(deformLen) : null;
                for (let v = start, vend = start + end; v < vend; v++) {
                  const val = r.readFloat() * scale;
                  if (verts && v < deformLen) verts[v] = val;
                }
                if (verts && !weighted && origVerts) {
                  for (let v = 0; v < deformLen; v++) verts[v] += origVerts[v];
                }
              }
              if (tl) tl.setFrame(fi, t, verts);
              if (fi < fc - 1) {
                if (tl) readCurve(r, fi, tl);
                else {
                  const ct = r.readUByte();
                  if (ct === 2) { r.readFloat(); r.readFloat(); r.readFloat(); r.readFloat(); }
                }
              }
            }
            if (tl) {
              timelines.push(tl);
              duration = Math.max(duration, tl.frames[fc - 1]);
            }
          }
        }
      }

      // Draw order timeline
      const nDo = r.readInt(true);
      if (nDo > 0) {
        const tl = new S.DrawOrderTimeline(nDo);
        const sc = sd.slots.length;
        for (let i = 0; i < nDo; i++) {
          const offsetCount = r.readInt(true);
          const drawOrder = new Array(sc).fill(-1);
          const unchanged = new Array(sc - offsetCount);
          let origIdx = 0;
          let unchIdx = 0;
          for (let ii = 0; ii < offsetCount; ii++) {
            const slotIndex = r.readInt(true);
            while (origIdx !== slotIndex) unchanged[unchIdx++] = origIdx++;
            drawOrder[origIdx + r.readInt(true)] = origIdx++;
          }
          while (origIdx < sc) unchanged[unchIdx++] = origIdx++;
          for (let ii = sc - 1; ii >= 0; ii--) {
            if (drawOrder[ii] === -1) drawOrder[ii] = unchanged[--unchIdx];
          }
          tl.setFrame(i, r.readFloat(), drawOrder);
        }
        timelines.push(tl);
        duration = Math.max(duration, tl.frames[nDo - 1]);
      }

      // Event timeline
      const nEv = r.readInt(true);
      if (nEv > 0) {
        const tl = new S.EventTimeline(nEv);
        for (let i = 0; i < nEv; i++) {
          const t = r.readFloat();
          const evData = sd.events[r.readInt(true)];
          const ev = new S.Event(t, evData);
          ev.intValue = r.readInt(false);
          ev.floatValue = r.readFloat();
          ev.stringValue = r.readBoolean() ? r.readString() : evData.stringValue;
          tl.setFrame(i, ev);
        }
        timelines.push(tl);
        duration = Math.max(duration, tl.frames[nEv - 1]);
      }

      sd.animations.push(new S.Animation(animName, timelines, duration));
    }

    return sd;
  }

  global.readSpine21Binary = readSkeletonData21;
})(typeof window !== "undefined" ? window : globalThis);
