/**
 * Bot detection utility to identify crawlers and bots by User-Agent string
 * Used to prevent bots from triggering API calls that cost money
 */

export function isBot(userAgent: string | null): boolean {
  if (!userAgent) return false
  
  const botPatterns = [
    // Search engine crawlers
    /googlebot/i,
    /bingbot/i,
    /slurp/i, // Yahoo
    /duckduckbot/i,
    /baiduspider/i,
    /yandex/i,
    /sogou/i,
    /exabot/i,
    /facebot/i,
    /ia_archiver/i, // Internet Archive
    /applebot/i,
    /facebookexternalhit/i,
    /twitterbot/i,
    /rogerbot/i,
    /linkedinbot/i,
    /embedly/i,
    /quora link preview/i,
    /showyoubot/i,
    /outbrain/i,
    /pinterest/i,
    /slackbot/i,
    /vkShare/i,
    /W3C_Validator/i,
    /whatsapp/i,
    /flipboard/i,
    /tumblr/i,
    /bitlybot/i,
    /skypeuripreview/i,
    /nuzzel/i,
    /redditbot/i,
    // Headless browsers and automation tools
    /headless/i,
    /phantom/i,
    /selenium/i,
    /webdriver/i,
    /puppeteer/i,
    /playwright/i,
    /scrapy/i,
    // Generic bot patterns (check last to avoid false positives)
    /bot/i,
    /crawler/i,
    /spider/i,
    /scraper/i,
  ]
  
  return botPatterns.some(pattern => pattern.test(userAgent))
}
