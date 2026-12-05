<!-- 20261205-009 -->

## 本机生图 API 4.11 支持参考图，骨架/剪影卡可控制姿势

本机生图 API（127.0.0.1:7645，4.11.0.0）的 /generate/image/generate/{user_id} 请求体已带 images 字段（PathFile / UrlFile / Base64File 三种），即支持参考图输入，不是纯文生图。

2026-12-05 实测：白底彩色骨架卡与黑色剪影卡各一张（768x1152）+ 中文角色 prompt，size=1024x1536、quality=low —— 两者都被严格遵循姿势，剪影卡四肢角度更准；单张 18–19 秒，约 1095 tokens（input 937，其中 image 864；

output 158 全为 image）。非流式仍需取 data[0].url 下载（b64_json 为空串）。

### 结论

姿势可控性成立。
