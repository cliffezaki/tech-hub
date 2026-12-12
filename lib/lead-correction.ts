import type { Article } from "@/lib/types"

// One-off editorial correction of the first automated edition. Preserve its permalink,
// publication date and byline. Never touch a manual article or a subsequent edit.
export function launchCorrection(article: Article): Partial<Article> | null {
    if (
        article.id !== "auto-lead-3a6aa30563c03f462afdcfe4b0d6ce20" ||
        article.publishedAt !== "2026-12-12T14:53:36.385Z" ||
        article.status !== "published" ||
        article.slug !== "samsung-gentle-monster-ai-glasses-launch" ||
        !article.content.includes("techradar.com/pro/this-mini-pc") ||
        !article.content.includes("leakdeck.com/launches") ||
        !article.title.startsWith("Samsung and Gentle Monster Debut AI Smart Glasses")
    )
        return null

    const title = "Google and Samsung’s AI Glasses Are Here. Will They Work With Your Phone?"
    const excerpt =
        "Warby Parker’s frames start at $395 and Gentle Monster’s cost $449. Both run Gemini, but the phone in your pocket could rule out the purchase altogether."
    return {
        title,
        excerpt,
        category: "Wearables",
        seoTitle: "Google and Samsung AI Glasses: Price and Phone Support",
        metaDescription: excerpt.slice(0, 160),
        readTime: "3 min read",
        imageAlt: "Vuzix Blade smart glasses, shown for illustration. The Samsung models have no display.",
        imageCredit: "Illustrative photo of a different model, the Vuzix Blade. " + article.imageCredit,
        quickFacts: [
            "Google and Samsung’s intelligent eyewear went on sale in the US on 10 December.",
            "Warby Parker’s frames start at $395, compared with $449 for Gentle Monster.",
            "Both ranges have a 12-megapixel camera and open-ear speakers.",
            "Google lists selected Pixel, Galaxy and iPhone models as compatible.",
            "The glasses give spoken directions without putting a screen in your line of sight.",
        ],
        content: `If you have $449 to spend on a pair of Gentle Monster’s new smart glasses, the first thing to check is the model number on your phone.

Google and Samsung’s intelligent eyewear went on sale in the US on 10 December. You can buy a pair from Warby Parker for $395 or pay an extra $54 for Gentle Monster’s take on the same technology. Either way, you will need a compatible phone to get the most out of them. And owning an Android phone alone doesn’t settle that question.

## Which Phones Make the Cut?

Google lists the Pixel 7 series and newer models running at least the September 2026 update of Android 17. On Samsung’s side, the list includes Galaxy S and S FE phones, as well as the Z Fold, Flip and Fold Ultra families running One UI 9.0 or later.

There’s support for Apple too. Google’s list starts at the iPhone 13 Pro. Engadget reports that you’ll need iOS 26.6 or later.

That leaves a fairly obvious question for anyone in Kenya using a Galaxy A series phone. Can you pair it with a set of glasses partly built by Samsung? The A series is absent from Google’s published list. If you’re thinking of importing a pair, check the exact handset and software version before paying for shipping. A US price tag also tells you little about what it will cost to have prescription lenses fitted locally.

## What Does the Extra $54 Buy You?

A different choice of frames. Engadget’s review found the same core hardware across the two collections. Both get a 12-megapixel camera, a touch surface on the arm and up to nine hours of battery life on a charge. How long that charge lasts will depend on how you use the glasses.

There’s no display in the lenses. Ask Google Maps for directions and you’ll hear the next turn through the speakers. If you’re walking along a street you don’t know, that saves you pulling out your phone at every junction. If you want to see how the whole route fits together, you’ll still reach for it.

## How Well Does Live Translation Work?

Google says the glasses can recognise and translate speech across more than 70 languages. A conversation is a tougher test than a demonstration.

In a hands-on test for The Verge, Victoria Song tried the feature with a relative speaking Korean. The glasses could translate what she said, but the delay made it difficult to keep up once she started speaking quickly. A video with several people talking proved even harder to follow.

That distinction matters. Waiting a moment for a menu translation is easy. Waiting for the end of one sentence while someone is already halfway through the next is a different experience.

## The Bottom Line

There are two decisions here. Check your phone first. Then work out whether the convenience of having directions, a camera and Gemini on your face is worth $395 to you. If it is, the only reason to spend another $54 is that you prefer how the Gentle Monster frames look or fit.

*Correction: An earlier version linked to unrelated coverage and misstated the translation features available at launch. We have corrected the references and clarified phone support. The photograph shows a different pair of smart glasses.*

## Sources

- [Samsung: US release and availability](https://news.samsung.com/us/samsung-announces-u-s-release-intelligent-eyewear-bringing-smart-way-world/)
- [Google: Frame collections, features and supported phones](https://blog.google/innovation-and-ai/technology/xr-ar/google-intelligent-eyewear-collections-pre-order/)
- [Engadget: Hardware, pricing and phone requirements](https://www.engadget.com/2341637/google-intelligent-eyewear-review/)
- [The Verge: A week with Google’s new glasses](https://www.theverge.com/tech/1053553/warby-parker-gentle-monster-google-android-xr-smart-glasses-hands-on)`,
    }
}
