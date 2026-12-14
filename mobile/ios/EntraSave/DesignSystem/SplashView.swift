import SwiftUI

/// Shown while the app checks the saved sign-in. Its first frame is the iOS
/// launch screen (Info.plist UILaunchScreen: LaunchLogo on LaunchBackground), so
/// the hand-off is seamless; then the logo settles, a glow breathes behind it
/// and the name and tagline rise in.
struct SplashView: View {
    @State private var revealed = false
    @State private var glow = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Color("LaunchBackground").ignoresSafeArea()

            LinearGradient(
                colors: [Color.white.opacity(0.10), .clear, Color.black.opacity(0.25)],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()
            .opacity(revealed ? 1 : 0)

            Circle()
                .fill(RadialGradient(colors: [Color(light: 0x34C48B, dark: 0x34C48B).opacity(0.45), .clear], center: .center, startRadius: 10, endRadius: 190))
                .frame(width: 380, height: 380)
                .scaleEffect(glow ? 1.08 : 0.9)
                .opacity(revealed ? 1 : 0)
                .blur(radius: 8)

            // The logo starts exactly where the launch screen drew it (centred),
            // then rises to make room for the name, which floats up into place.
            ZStack {
                Image("LaunchLogo")
                    .shadow(color: .black.opacity(revealed ? 0.25 : 0), radius: 24, y: 12)
                    .scaleEffect(revealed ? 0.86 : 1)
                    .offset(y: revealed ? -46 : 0)

                VStack(spacing: 6) {
                    Text("EntraSave")
                        .font(.system(size: 38, weight: .bold, design: .rounded))
                        .foregroundStyle(.white)
                    Text("Your money, made simple.")
                        .font(.callout.weight(.medium))
                        .foregroundStyle(.white.opacity(0.75))
                }
                .fixedSize()
                .offset(y: revealed ? 72 : 86)
                .opacity(revealed ? 1 : 0)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("EntraSave")

            VStack {
                Spacer()
                ProgressView()
                    .tint(.white.opacity(0.8))
                    .opacity(revealed ? 1 : 0)
                    .padding(.bottom, 56)
            }
        }
        .onAppear {
            withAnimation(.spring(response: 0.7, dampingFraction: 0.82).delay(0.05)) { revealed = true }
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 1.6).repeatForever(autoreverses: true)) { glow = true }
        }
    }
}

#Preview { SplashView() }
