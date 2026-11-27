export function parseMediaUrl(rawUrl, blockType = 'video') {
  const url = (rawUrl || '').trim();
  if (!url) {
    return { source: 'none', embedUrl: '', isValid: true };
  }

  // YouTube (watch, embed, shorts, youtu.be)
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) {
    return {
      source: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
      isValid: true,
    };
  }

  // Google Docs / Slides / Sheets
  const gDocsMatch = url.match(
    /docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/
  );
  if (gDocsMatch) {
    const docKind = gDocsMatch[1];
    const fileId = gDocsMatch[2];
    return {
      source: 'gdrive',
      embedUrl: `https://docs.google.com/${docKind}/d/${fileId}/preview`,
      isValid: true,
    };
  }

  // Google Drive files (/file/d/<ID>/..., open?id=<ID>, uc?id=<ID>)
  const gDriveMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/uc\?(?:export=\w+&)?id=([a-zA-Z0-9_-]+)/);

  if (gDriveMatch) {
    const fileId = gDriveMatch[1];
    const lowerUrl = url.toLowerCase();

    if (blockType === 'image' && !lowerUrl.endsWith('.gif')) {
      return {
        source: 'gdrive',
        embedUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
        isValid: true,
      };
    }

    return {
      source: 'gdrive',
      embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      isValid: true,
    };
  }

  // Пряме посилання на зображення (включно з .gif) або зовнішній ресурс
  if (/^https?:\/\/.+/i.test(url)) {
    return {
      source: 'direct',
      embedUrl: url,
      isValid: true,
    };
  }

  return {
    source: 'none',
    embedUrl: '',
    isValid: false,
  };
}