import { jsonResponse, getQuery } from '../lib/http.js';
import { listWorldsByTime, listWorldsByLikes, listWorldsByAuthor, getAuthor } from '../lib/dynamo.js';
import { generatePresignedUrl } from '../lib/s3.js';

const PREVIEW_BUCKET = process.env.PREVIEW_BUCKET;

export async function handler(event) {
  try {
    const index = parseInt(getQuery(event, 'index', '0'), 10) || 0;
    const number = parseInt(getQuery(event, 'number', '9'), 10) || 9;
    const sort = getQuery(event, 'sort', 'time');
    const word = getQuery(event, 'word', '');

    let items = [];
    let res;

    // Fetch a window bigger than needed to emulate index-based paging
    const limit = index + number + 1;

    if (sort === 'likes') {
      res = await listWorldsByLikes(limit);
    } else if (sort === 'author' && word) {
      res = await listWorldsByAuthor(word, limit);
    } else {
      res = await listWorldsByTime(limit);
    }

    items = res.Items || [];
    const pageItems = items.slice(index, index + number);

    if (pageItems.length === 0) {
      return jsonResponse(200, [{ isEnd: true }]);
    }

    const enriched = await Promise.all(
      pageItems.map(async (item) => {
        const previewImageKey = `${item.author_uid}-${item.serial}`;
        const preview_url = await generatePresignedUrl(0, PREVIEW_BUCKET, previewImageKey);
        const author = await getAuthor(item.author_uid);
        return {
          ...item,
          author_name: author?.author_name || 'Anonymous',
          preview_url,
          serial: item.serial
        };
      })
    );

    if (index + number >= items.length) {
      enriched.push({ isEnd: true });
    }

    return jsonResponse(200, enriched);
  } catch (err) {
    console.error('getPreviews error', err);
    return jsonResponse(500, { error: 'Failed to load previews' });
  }
}
