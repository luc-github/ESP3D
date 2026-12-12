const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");

module.exports = {
    mode: "development",
    entry: path.resolve(__dirname, "../src/index.tsx"),
    output: {
        filename: "[name].bundle.js",
        path: path.resolve(__dirname, "../dist"),
    },
    resolve: {
        extensions: [".tsx", ".ts", ".js"],
    },
    devServer: {
        historyApiFallback: true, // serve index.html on 404 so a full reload works
        open: true,
        static: {
            directory: path.resolve(__dirname, "../dist"),
        },
        port: 8088,
        // Mock ESP3D backend (config/server.js). Only the firmware endpoints are
        // proxied, so the page itself keeps working when the mock is not running.
        proxy: [
            {
                context: ["/command", "/files", "/sdfiles", "/upload"],
                target: "http://localhost:8080",
            },
        ],
    },
    stats: "minimal",
    devtool: "source-map",
    plugins: [
        new HtmlWebpackPlugin({
            template: path.join(__dirname, "../src/index.html"),
            inject: true,
        }),
    ],
    module: {
        rules: [
            {
                test: /\.tsx?$/,
                exclude: /node_modules/,
                use: "ts-loader",
            },
            {
                test: /\.css$/,
                use: ["style-loader", "css-loader"],
            },
        ],
    },
};
