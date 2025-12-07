import { useEffect, useState } from "react";

export function useImages(paths) {
  const [imgs, setImgs] = useState({});

  useEffect(() => {
    let mounted = true;
    const entries = Object.entries(paths || {});
    if (!entries.length) return setImgs({});

    Promise.all(entries.map(([key, src]) => new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve([key, img]);
      img.onerror = () => resolve([key, null]);
      img.src = src;
    }))).then(pairs => {
      if (!mounted) return;
      const map = Object.fromEntries(pairs);
      setImgs(map);
    });

    return () => { mounted = false; };
  }, [JSON.stringify(paths)]);

  return imgs;
}
