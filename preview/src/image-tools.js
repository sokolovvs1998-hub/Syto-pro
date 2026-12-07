(function (root) {
  "use strict";
  async function canvasFrom(
    file,
    { max = 1800, quarterTurns = 0, contrast = false } = {},
  ) {
    if (!file?.size || file.size > 20_000_000) throw new Error("size");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("image"));
        image.src = url;
      });
      const { naturalWidth: w, naturalHeight: h } = image;
      if (!w || !h || w * h > 80_000_000) throw new Error("size");
      const scale = Math.min(1, max / Math.max(w, h)),
        width = Math.max(1, Math.round(w * scale)),
        height = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = quarterTurns % 2 ? height : width;
      canvas.height = quarterTurns % 2 ? width : height;
      const ctx = canvas.getContext("2d", { willReadFrequently: contrast });
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((quarterTurns * Math.PI) / 2);
      ctx.drawImage(image, -width / 2, -height / 2, width, height);
      if (contrast) {
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = pixels.data;
        let low = 255,
          high = 0;
        for (let i = 0; i < data.length; i += 4) {
          const grey =
            data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          data[i] = data[i + 1] = data[i + 2] = grey;
          low = Math.min(low, grey);
          high = Math.max(high, grey);
        }
        if (high - low > 15) {
          for (let i = 0; i < data.length; i += 4)
            data[i] =
              data[i + 1] =
              data[i + 2] =
                ((data[i] - low) * 255) / (high - low);
        }
        ctx.putImageData(pixels, 0, 0);
      }
      return canvas;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  root.SytoImages = { canvasFrom };
})(globalThis);
