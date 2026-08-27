export const siteConfig = {
  name: "上影节观影地图",
  authorName: "上影节观影地图",
  homepageUrl: "https://zhoutian.day/",
  updatedFallback: "2026-06-13",
  xiaohongshuImagePath: "images/小红书.jpg",
  wechatQrImagePath: "images/公众号.png",
  disclaimer: "本工具为个人整理的非官方观影辅助工具，排片、购票与活动信息请以上海国际电影节官方发布为准。",
};

export function assetUrl(path) {
  const base = import.meta.env.BASE_URL || "./";
  return `${base}${path}`.replace(/([^:]\/)\/+/g, "$1");
}
