const google = require('googlethis');

exports.search = async (req, res) => {
    try {
        const { q } = req.query;
        if (!q) {
            return res.status(400).json({ error: 'Arama kelimesi gerekli' });
        }

        const options = {
            page: 0,
            safe: false, // set safe search to false (optional)
            parse_ads: false, // If set to true sponsored results will be parsed
            additional_params: {
                hl: 'tr'
            }
        };

        const images = await google.image(q, options);
        res.json(images);
    } catch (err) {
        console.error("Görsel arama hatası:", err);
        res.status(500).json({ error: 'Görsel aranırken bir hata oluştu.' });
    }
};
