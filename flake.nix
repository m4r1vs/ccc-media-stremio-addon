{
  description = "Stremio addon for media.ccc.de VoD talks and live streams";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
  };

  outputs = {
    self,
    nixpkgs,
  }: let
    lib = nixpkgs.lib;
    supportedSystems = [
      "x86_64-linux"
      "aarch64-linux"
      "aarch64-darwin"
      "x86_64-darwin"
    ];
    forAllSystems = lib.genAttrs supportedSystems;
  in {
    devShells = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
    in {
      default = pkgs.mkShell {
        packages = [pkgs.bun];
      };
    });

    packages = forAllSystems (system: let
      pkgs = import nixpkgs {inherit system;};
      ccc-stremio = pkgs.stdenv.mkDerivation {
        pname = "ccc-stremio";
        version = "1.0.0";
        src = lib.cleanSourceWith {
          src = ./.;
          filter = path: type: let
            baseName = baseNameOf path;
          in
            (lib.cleanSourceFilter path type)
            && !(lib.elem baseName [
              "result"
              "dist"
              "node_modules"
              ".git"
            ]);
        };

        nativeBuildInputs = [
          pkgs.bun
          pkgs.makeWrapper
        ];

        buildPhase = ''
          runHook preBuild
          bun build ./src/index.ts --outdir ./dist --target bun
          runHook postBuild
        '';

        doCheck = true;
        checkPhase = ''
          runHook preCheck
          bun test
          runHook postCheck
        '';

        installPhase = ''
          runHook preInstall
          mkdir -p $out/dist $out/bin
          cp -R ./dist/* $out/dist/
          makeWrapper ${lib.getExe pkgs.bun} $out/bin/ccc-stremio \
            --run "cd $out/dist" \
            --add-flags "$out/dist/index.js" \
            --set NODE_ENV production
          runHook postInstall
        '';

        meta = {
          description = "Stremio addon for media.ccc.de VoD talks and live streams";
          homepage = "https://github.com/m4r1vs/ccc-media-stremio-addon";
          mainProgram = "ccc-stremio";
          platforms = supportedSystems;
        };
      };
    in {
      inherit ccc-stremio;
      default = ccc-stremio;
    });
  };
}
