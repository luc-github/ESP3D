const path = require("path");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const { CleanWebpackPlugin } = require("clean-webpack-plugin");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const HtmlMinimizerPlugin = require("html-minimizer-webpack-plugin");
const HtmlInlineScriptPlugin = require("html-inline-script-webpack-plugin");
const HTMLInlineCSSWebpackPlugin =
    require("html-inline-css-webpack-plugin").default;
const Compression = require("compression-webpack-plugin");
const TerserPlugin = require("terser-webpack-plugin");
const zopfli = require("@gfx/zopfli");

module.exports = {
    mode: "production",
    entry: path.resolve(__dirname, "../src/index.ts"),
    output: {
        filename: "[name].[contenthash].js",
        path: path.resolve(__dirname, "../dist"),
    },
    resolve: {
        extensions: [".ts", ".js"],
    },
    module: {
        rules: [
            {
                test: /\.css$/,
                use: [MiniCssExtractPlugin.loader, "css-loader"],
            },
            {
                test: /\.ts$/,
                exclude: /node_modules/,
                // loaders run bottom-up: compile TS, then collapse template whitespace
                use: [
                    path.resolve(__dirname, "minify-templates.js"),
                    {
                        loader: "ts-loader",
                        // no comments, so the whitespace pass can't join code into one
                        options: { compilerOptions: { removeComments: true } },
                    },
                ],
            },
        ],
    },
    plugins: [
        // always deletes the dist folder first in each build run.
        new CleanWebpackPlugin(),
        new MiniCssExtractPlugin({
            filename: "[name].css",
            chunkFilename: "[id].css",
        }),
        new HtmlWebpackPlugin({
            template: path.join(__dirname, "../src/index.html"),
            inject: "body",
        }),
        new HtmlInlineScriptPlugin({
            scriptMatchPattern: [/.+[.]js$/],
            htmlMatchPattern: [/index.html$/],
        }),
        new HTMLInlineCSSWebpackPlugin(),
        new Compression({
            test: /\.(html)$/,
            filename: "[path][base].gz",
            // zopfli writes standard gzip, 5-10 % smaller than zlib -9
            algorithm(input, options, callback) {
                zopfli.gzip(input, { numiterations: 50 }, callback);
            },
            exclude: /.map$/,
            deleteOriginalAssets: "keep-source-map",
        }),
    ],
    optimization: {
        minimize: true,
        minimizer: [
            new TerserPlugin({
                extractComments: false,
                terserOptions: {
                    ecma: 2020,
                    compress: { passes: 3, pure_getters: true },
                    format: { comments: false },
                },
            }),
            new HtmlMinimizerPlugin({
                minify: HtmlMinimizerPlugin.htmlMinifierTerser,
                minimizerOptions: {
                    collapseWhitespace: true,
                    minifyCSS: true,
                    minifyJS: true,
                },
            }),
        ],
    },
    devtool: "source-map",
};
