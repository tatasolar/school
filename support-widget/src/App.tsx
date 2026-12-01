import { useState, useEffect, useRef } from 'react';
import AdminDashboard from './components/AdminDashboard';
import ChatWidget from './components/ChatWidget';

function App() {
  const [route, setRoute] = useState<string>(window.location.hash);
  const [mouseX, setMouseX] = useState(0);
  const [mouseY, setMouseY] = useState(0);
  const birdGroupRef = useRef<SVGGElement>(null);
  const lastShakeTimeRef = useRef(0);
  const isClassroomEmbed = new URLSearchParams(window.location.search).get('embed') === 'classroom';

  useEffect(() => {
    const handler = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const moved = e.clientX !== mouseX || e.clientY !== mouseY;
      setMouseX(e.clientX);
      setMouseY(e.clientY);

      // Trigger shake animation on mouse movement
      if (moved && birdGroupRef.current) {
        const now = Date.now();
        if (now - lastShakeTimeRef.current > 500) {
          lastShakeTimeRef.current = now;
          
          // Alternate between shake-right and shake-left
          const isRight = Math.random() > 0.5;
          birdGroupRef.current.classList.remove('shaking-right', 'shaking-left');
          
          // Trigger reflow to restart animation
          void birdGroupRef.current.getBBox();
          
          birdGroupRef.current.classList.add(isRight ? 'shaking-right' : 'shaking-left');
          
          // Remove animation class after it completes
          setTimeout(() => {
            if (birdGroupRef.current) {
              birdGroupRef.current.classList.remove('shaking-right', 'shaking-left');
            }
          }, 400);
        }
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [mouseX, mouseY]);

  if (isClassroomEmbed) {
    return (
      <div className="min-h-screen bg-transparent">
        <ChatWidget initiallyOpen />
      </div>
    );
  }

  const isAdmin = route.startsWith('#/admin');

  if (isAdmin) {
    return <AdminDashboard />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-yellow-50 to-green-100">
      {/* Hero Section */}
      <div className="max-w-5xl mx-auto px-6 py-16">
        <div className="text-center">
          <div className="inline-flex items-center gap-3 mb-8">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-green-500 to-yellow-400 flex items-center justify-center shadow-2xl overflow-hidden">
              {/* Animated Popat SVG */}
              <svg width="56" height="60" viewBox="0 0 88 94" fill="none" xmlns="http://www.w3.org/2000/svg" className="propat-shake">
                <style>{`
                  .propat-shake { 
                    transform-origin: center center;
                    cursor: pointer;
                  }
                  .propat-shake-g { 
                    transform-origin: center center;
                    transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
                  }
                  .propat-shake-g.shaking-right {
                    animation: shake-right 0.4s ease-in-out;
                  }
                  .propat-shake-g.shaking-left {
                    animation: shake-left 0.4s ease-in-out;
                  }
                  @keyframes shake-right {
                    0% { transform: rotate(0deg); }
                    25% { transform: rotate(18deg); }
                    50% { transform: rotate(0deg); }
                    100% { transform: rotate(0deg); }
                  }
                  @keyframes shake-left {
                    0% { transform: rotate(0deg); }
                    25% { transform: rotate(-18deg); }
                    50% { transform: rotate(0deg); }
                    100% { transform: rotate(0deg); }
                  }
                `}</style>
                <g className="propat-shake-g" ref={birdGroupRef}>
                  <path d="M63.3219 0.999991C61.9469 2.49999 61.9469 2.49999 60.3219 3.99999C59.6619 3.99999 59.0019 3.99999 58.3219 3.99999C58.3219 4.65999 58.3219 5.31999 58.3219 5.99999C64.2619 6.32999 70.2019 6.65999 76.3219 6.99999C73.7504 9.57145 71.7169 9.80117 68.1969 10.625C67.1012 10.8854 66.0055 11.1458 64.8766 11.4141C64.0335 11.6074 63.1905 11.8008 62.3219 12C62.951 12.2565 63.58 12.513 64.2281 12.7773C74.5655 17.4011 80.0223 24.2081 84.4117 34.5195C88.3609 45.2822 87.4704 57.7549 82.8727 68.1289C76.367 80.1734 66.8849 87.7335 54.0055 92.1328C50.0001 93.0757 46.4928 93.1977 42.3844 93.125C41.7006 93.116 41.0167 93.1069 40.3121 93.0976C38.6486 93.0744 36.9852 93.0385 35.3219 93C35.9716 91.2365 35.9716 91.2365 36.6344 89.4375C41.0396 76.0959 43.6914 61.6673 39.3219 48C39.1002 47.2652 38.8785 46.5305 38.65 45.7734C37.7659 43.4798 36.9512 41.8462 35.3219 40C32.9751 39.0355 30.6623 38.5263 28.1891 37.9648C20.9308 35.5223 13.4676 29.433 9.3219 23C9.3375 20.2015 10.0386 19.2947 11.9664 17.2891C20.5284 10.7172 29.5564 5.60263 40.3219 3.99999C41.366 3.84015 42.4102 3.6803 43.486 3.51562C45.7299 3.17516 47.9747 2.84041 50.2203 2.51171C52.8776 2.0733 55.413 1.51588 58.0094 0.812491C61.3219 -9.34453e-06 61.3219 -9.34453e-06 63.3219 0.999991Z" fill="#3B82F6" fillOpacity="0.562"/>
                  <path d="M63.3219 0.999991C61.9469 2.49999 61.9469 2.49999 60.3219 3.99999C59.6619 3.99999 59.0019 3.99999 58.3219 3.99999C58.3219 4.65999 58.3219 5.31999 58.3219 5.99999C64.2619 6.32999 70.2019 6.65999 76.3219 6.99999C73.7504 9.57145 71.7169 9.80117 68.1969 10.625C67.1012 10.8854 66.0055 11.1458 64.8766 11.4141C64.0335 11.6074 63.1905 11.8008 62.3219 12C62.951 12.2565 63.58 12.513 64.2281 12.7773C74.5655 17.4011 80.0223 24.2081 84.4117 34.5195C88.3609 45.2822 87.4704 57.7549 82.8727 68.1289C76.367 80.1734 66.8849 87.7335 54.0055 92.1328C50.0001 93.0757 46.4928 93.1977 42.3844 93.125C41.7006 93.116 41.0167 93.1069 40.3121 93.0976C38.6486 93.0744 36.9852 93.0385 35.3219 93C35.9716 91.2365 35.9716 91.2365 36.6344 89.4375C41.0396 76.0959 43.6914 61.6673 39.3219 48C39.1002 47.2652 38.8785 46.5305 38.65 45.7734C37.7659 43.4798 36.9512 41.8462 35.3219 40C32.9751 39.0355 30.6623 38.5263 28.1891 37.9648C20.9308 35.5223 13.4676 29.433 9.3219 23C9.3375 20.2015 10.0386 19.2947 11.9664 17.2891C20.5284 10.7172 29.5564 5.60263 40.3219 3.99999C41.366 3.84015 42.4102 3.6803 43.486 3.51562C45.7299 3.17516 47.9747 2.84041 50.2203 2.51171C52.8776 2.0733 55.413 1.51588 58.0094 0.812491C61.3219 -9.34453e-06 61.3219 -9.34453e-06 63.3219 0.999991Z" fill="#FACC15"/>
                  <path d="M61.1539 0.326294C61.7663 0.347906 62.2327 0.56843 63.1578 1.0304C61.8822 2.42187 61.8416 2.46155 60.2838 3.89954H58.2223V6.09485L58.316 6.09973C64.1826 6.42565 70.0495 6.75148 76.0895 7.08704C73.6174 9.48592 71.6259 9.71968 68.1744 10.5275H68.1735L64.8531 11.3165C64.0104 11.5098 63.1677 11.7033 62.3219 12C62.951 12.2565 63.58 12.513 64.2281 12.7773C74.5655 17.4011 80.0223 24.2081 83.9059 33.6036L84.3199 34.5587C88.2571 45.2933 87.3676 57.7366 82.7799 68.088C76.2881 80.1029 66.8304 87.644 53.9781 92.0353C49.9864 92.9745 46.49 93.0972 42.3864 93.0245H42.3854L40.3131 92.9972C38.6966 92.9746 37.0801 92.9398 35.4635 92.9025C36.0651 91.2697 36.0823 91.2249 36.7281 89.4718L36.7291 89.4689C41.0676 76.3295 43.7123 62.119 39.6168 48.6124L39.4176 47.9698C39.196 47.2355 38.974 46.5009 38.7457 45.7443L38.7438 45.7374L38.4127 44.9044C37.6394 43.0231 36.8322 41.5599 35.3971 39.9337L35.3815 39.9161L35.36 39.9073L34.9186 39.7316C32.7145 38.876 30.531 38.3929 28.2155 37.8673C20.9912 35.4344 13.5579 29.3748 9.42151 22.9698C9.4317 21.5965 9.61075 20.6949 10.0162 19.8927C10.4263 19.0816 11.0722 18.364 12.0358 17.3615C20.5885 10.7979 29.5983 5.69734 40.3365 4.09875L43.5006 3.61438C45.7444 3.27395 47.9895 2.93915 50.235 2.61047H50.2369C52.8973 2.17153 55.4356 1.61246 58.0348 0.908325C59.6968 0.500655 60.5077 0.303575 61.1539 0.326294Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M63.6058 0.785955C62.2234 2.30665 62.2234 2.30665 60.5897 3.82734C59.9262 3.82734 59.2627 3.82734 58.579 3.82734C58.579 4.49645 58.579 5.16555 58.579 5.85493C64.5508 6.18949 70.5227 6.52404 76.6754 6.86873C74.0902 9.47567 72.0457 9.70855 68.5069 10.5437C67.4054 10.8077 66.3038 11.0717 65.1688 11.3437C64.3213 11.5397 63.4737 11.7357 62.6005 11.9377C63.2329 12.1978 63.8653 12.4578 64.5169 12.7258C74.9096 17.4133 80.3957 24.3142 84.8086 34.7679C88.7789 45.679 87.8837 58.3238 83.2613 68.841C78.5793 77.582 71.5909 85.5965 62.6005 90C61.6051 89.4982 61.6051 89.4982 60.5897 88.9862C61.585 88.6517 62.5803 88.3171 63.6058 87.9724C64.6732 86.1057 64.6732 86.1057 65.6165 83.9172C66.5649 82.5128 67.5295 81.1193 68.5069 79.7353C75.6805 69.0527 77.749 58.0641 76.6754 45.393C74.8575 36.0868 69.5815 26.9957 62.137 21.145C59.6446 19.579 57.2325 18.2299 54.5576 17.0067C53.976 16.7381 53.3943 16.4696 52.795 16.1929C47.4245 13.9138 42.5695 13.4178 36.7754 13.4584C35.4604 13.4594 35.4604 13.4594 34.1189 13.4604C27.2624 13.6185 22.0224 14.9808 15.7846 17.9254C13.338 19.0343 13.338 19.0343 10.3219 19.0343C19.2023 11.3909 28.8177 5.57844 40.4826 3.82734C41.5323 3.66529 42.5821 3.50324 43.6636 3.33629C45.9196 2.99113 48.1764 2.65176 50.4341 2.31853C53.1055 1.87407 55.6545 1.30896 58.2649 0.595868C61.5951 -0.227841 61.5951 -0.227841 63.6058 0.785955Z" fill="#22C55E"/>
                  <path d="M61.4264 0.101562C62.0422 0.123479 62.5112 0.346739 63.442 0.81543C62.1574 2.22847 62.1178 2.26769 60.5494 3.72754H58.4791V5.94922L58.5739 5.95508C64.4721 6.28551 70.3704 6.61585 76.443 6.95605C73.9567 9.38978 71.9549 9.62715 68.484 10.4463C67.3824 10.7103 66.2801 10.9741 65.1451 11.2461C64.2979 11.442 63.4506 11.638 62.5778 11.8398L62.2721 11.9111L62.5621 12.0303C63.1936 12.2899 63.8256 12.5489 64.4762 12.8164V12.8174C74.8399 17.492 80.3107 24.37 84.7164 34.8066C88.6751 45.6899 87.7821 58.306 83.1696 68.8008C78.5018 77.5125 71.5424 85.4927 62.5992 89.8877C61.7226 89.4457 61.6424 89.4043 60.8483 89.0039C61.768 88.6948 62.6899 88.3858 63.6373 88.0674L63.6735 88.0547L63.693 88.0225C64.7608 86.155 64.7634 86.1483 65.7037 83.9668C66.6503 82.5652 67.6129 81.1744 68.5885 79.793L68.5895 79.791C75.778 69.0861 77.851 58.0739 76.776 45.3848L76.774 45.374L76.5924 44.5C74.6822 35.7705 69.7615 27.3133 62.8922 21.626L62.1989 21.0664L62.1901 21.0605L61.2574 20.4824C59.3969 19.3461 57.5567 18.3255 55.5924 17.3818L54.5992 16.916C54.0177 16.6475 53.4358 16.3792 52.8365 16.1025V16.1016L52.8336 16.1006C47.7827 13.9572 43.1867 13.3869 37.8522 13.3574L36.775 13.3584C35.4603 13.3594 35.4602 13.3594 34.1188 13.3604H34.1168C27.2458 13.5189 21.9921 14.8846 15.7438 17.834C14.5168 18.3901 13.916 18.662 13.2467 18.7979C12.6177 18.9255 11.9258 18.9331 10.5944 18.9336C19.1317 11.6224 28.3479 6.02207 39.4117 4.10156L40.4977 3.92578C41.5473 3.76375 42.597 3.60151 43.6783 3.43457C45.9341 3.08944 48.1913 2.7502 50.4489 2.41699H50.4508C53.1245 1.97215 55.6755 1.40588 58.2877 0.692383L58.2887 0.693359C59.961 0.279723 60.7765 0.0784816 61.4264 0.101562Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M35.3219 39C43.559 39.4576 51.0342 42.0635 56.6969 48.3125C63.2833 56.8767 65.0858 65.3193 64.3219 76C62.5877 86.6988 62.5877 86.6988 59.65 89.7188C54.0386 92.8069 48.6958 93.2367 42.3844 93.125C41.7006 93.116 41.0167 93.107 40.3121 93.0977C38.6486 93.0744 36.9852 93.0385 35.3219 93C35.755 91.8244 36.1881 90.6488 36.6344 89.4375C42.4542 71.8118 43.495 55.7827 35.3219 39Z" fill="#49A7DC"/>
                  <path d="M35.485 39.1104C43.3806 39.5778 50.5555 42.0363 56.0885 47.8066L56.6227 48.3799C63.1853 56.9162 64.984 65.3294 64.2233 75.9844C63.3553 81.3387 62.9229 84.0024 62.3424 85.707C61.768 87.3937 61.0509 88.1353 59.5905 89.6367C54.0062 92.7066 48.6878 93.1369 42.3864 93.0254H42.3854C41.7016 93.0164 41.0176 93.0073 40.3131 92.998C38.6966 92.9754 37.0801 92.9406 35.4635 92.9033C35.8805 91.7713 36.2985 90.6379 36.7281 89.4717L36.7291 89.4688C42.5363 71.8812 43.5923 55.8682 35.485 39.1104Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M48.3219 15C53.7755 17.6294 58.2746 22.1992 60.3219 28C60.3996 30.332 60.4116 32.6684 60.3219 35C59.0709 34.9652 59.0709 34.9652 57.7946 34.9297C50.0033 34.8047 43.2246 35.4066 35.8219 37.8125C31.717 38.1204 28.1139 36.4623 24.3219 35C23.9045 29.0521 24.2989 24.7088 28.3219 20C34.12 14.4806 40.5916 13.8241 48.3219 15Z" fill="#F5F8F9"/>
                  <path d="M28.3972 20.0642C34.1579 14.5853 40.5864 13.9258 48.2908 15.0955C53.7142 17.7139 58.1843 22.258 60.2224 28.0203C60.2985 30.3118 60.3106 32.607 60.2254 34.8972C59.0728 34.8652 59.039 34.8644 57.7976 34.8298H57.7957C50.0022 34.7049 43.2149 35.3058 35.8035 37.7127C31.7521 38.0131 28.1932 36.3884 24.4168 34.9295C24.2127 31.9853 24.2126 29.4435 24.7547 27.0574C25.3001 24.6565 26.3955 22.4072 28.3972 20.0642Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M45.3219 19C47.2594 20.0625 47.2594 20.0625 48.3219 22C48.6872 25.4094 48.936 27.8802 47.2594 30.9375C44.1566 32.639 41.7842 32.4252 38.3219 32C35.8219 30.4375 35.8219 30.4375 34.3219 28C34.3844 24.375 34.3844 24.375 35.3219 21C39.0168 18.5368 40.9548 18.6101 45.3219 19Z" fill="#1F1F1F"/>
                  <path d="M40.0856 19.0289C41.5586 18.7911 43.1171 18.9032 45.2916 19.0972C46.2535 19.6247 46.7194 19.8824 47.0797 20.2427C47.4399 20.6031 47.6968 21.069 48.2242 22.0308C48.5874 25.421 48.8259 27.8543 47.1842 30.8638C44.1307 32.5297 41.7938 32.3249 38.3551 31.9029C37.1145 31.1275 36.5047 30.7449 36.0172 30.2574C35.5308 29.7709 35.1637 29.1783 34.4215 27.9722C34.4525 26.1771 34.4692 25.2831 34.5924 24.4205C34.7154 23.5596 34.9452 22.7285 35.4078 21.063C37.2325 19.8503 38.62 19.2654 40.0856 19.0289Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M32.3219 42C36.7421 45.9249 38.0358 51.152 38.4669 56.9502C38.7043 63.3368 38.8203 69.7528 37.3219 76C30.988 76.3455 26.2193 75.2934 20.3219 73C19.4674 62.1044 23.2515 51.3229 30.3219 43C30.9819 42.67 31.6419 42.34 32.3219 42Z" fill="#807F80"/>
                  <path d="M32.3043 42.1201C36.3822 45.7696 37.7655 50.5453 38.276 55.8789L38.3668 56.958C38.6032 63.3188 38.717 69.6954 37.2408 75.9033C30.9829 76.2343 26.2538 75.1944 20.4166 72.9297C19.5842 62.0909 23.3516 51.367 30.3834 43.0811C31.0177 42.7639 31.652 42.4463 32.3043 42.1201Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M34.3219 13C41.9153 12.5303 49.8989 12.3006 56.3219 17C57.0914 19.6445 57.0914 19.6445 57.3219 22C56.823 21.5669 56.3242 21.1338 55.8102 20.6875C49.106 15.4878 43.6162 15.3077 35.3219 16C34.9919 15.01 34.6619 14.02 34.3219 13Z" fill="#FACC15"/>
                  <path d="M34.4576 13.0925C42.0051 12.6288 49.8861 12.4331 56.235 17.0612C56.6138 18.3629 56.8035 19.0131 56.9264 19.6276C57.0411 20.201 57.0964 20.7443 57.1959 21.7585L55.8756 20.612L55.8717 20.6081L55.2438 20.1344C52.1241 17.8343 49.2408 16.6093 46.1803 16.0358C42.9393 15.4286 39.5046 15.5519 35.3912 15.8932L34.4576 13.0925Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M24.3219 46C25.3119 46.99 26.3019 47.98 27.3219 49C26.0719 51.9375 26.0719 51.9375 24.3219 55C22.1344 55.875 22.1344 55.875 20.3219 56C21.4313 52.5133 22.5853 49.2252 24.3219 46Z" fill="#E3E3E3"/>
                  <path d="M27.2028 49.0215C25.9844 51.8845 25.9705 51.9118 24.2516 54.9199C23.177 55.3497 22.6437 55.5629 22.1569 55.6846C21.6945 55.8001 21.2732 55.8335 20.4625 55.8896C21.5442 52.4992 22.6736 49.3015 24.3473 46.166L27.2028 49.0215Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M24.3219 46C25.3119 46.99 26.3019 47.98 27.3219 49C26.7238 50.1344 26.1257 51.2688 25.5094 52.4375C23.5816 56.2657 22.1917 60.1225 20.9352 64.2148C20.3219 66 20.3219 66 19.3219 67C19.0883 68.8489 18.9089 70.7049 18.7594 72.5625C18.6756 73.5744 18.5918 74.5863 18.5055 75.6289C18.4449 76.4114 18.3843 77.1938 18.3219 78C17.9919 78 17.6619 78 17.3219 78C16.8419 65.6619 18.5101 56.822 24.3219 46Z" fill="#CDCDCD"/>
                  <path d="M27.1982 49.0176C26.6114 50.1303 26.0253 51.2442 25.4208 52.3906L25.4198 52.3926C23.4891 56.2267 22.0978 60.0885 20.8407 64.1826C20.5327 65.0793 20.3829 65.514 20.1874 65.8516C19.9936 66.1861 19.7536 66.427 19.2509 66.9297L19.2274 66.9531L19.2226 66.9873C18.9887 68.8381 18.8096 70.696 18.6601 72.5547L18.4062 75.6211C18.3479 76.3738 18.2893 77.1266 18.2294 77.9004H17.4189C16.9535 65.6726 18.6107 56.8883 24.3466 46.166L27.1982 49.0176Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                  <path d="M7.3219 26C10.0413 27.0683 11.3072 27.9812 13.1344 30.3125C17.2529 35.3723 22.0047 38.3051 28.3219 40C26.8867 43.7675 25.1797 47.2987 23.3219 50.875C18.9487 59.6321 17.8762 67.2995 17.3219 77C9.67098 72.7349 4.44365 66.1646 1.3219 58C-1.09567 48.7326 -0.271949 38.4664 4.41175 30.0391C5.32546 28.6539 6.31518 27.3192 7.3219 26Z" fill="#040404"/>
                  <path d="M7.35547 26.1211C8.67503 26.6431 9.64336 27.1282 10.5029 27.7627C11.3777 28.4084 12.145 29.2122 13.0557 30.374L13.0566 30.376C17.1658 35.4243 21.9061 38.3621 28.1885 40.0664C26.7633 43.7904 25.0736 47.2868 23.2334 50.8291L23.2324 50.8301C18.8746 59.5563 17.7888 67.2032 17.2314 76.833C9.68191 72.5801 4.51366 66.0639 1.41797 57.9717C-0.917651 49.0156 -0.218411 39.1278 4.07227 30.8809L4.49902 30.0879C5.39581 28.7288 6.36656 27.4181 7.35547 26.1211Z" stroke="#3B82F6" strokeOpacity="0.501961" strokeWidth="0.2"/>
                </g>
              </svg>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold bg-gradient-to-r from-green-600 to-yellow-500 bg-clip-text text-transparent animate-flock inline-block">
              Agent Support
            </h1>
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-800 mb-4 animate-flock-slow inline-block">
            AI-Powered Customer Support
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto mb-12">
            Get instant help from our AI assistant and human agents. Try the chat widget in the bottom right corner.
          </p>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
          <div className="bg-white rounded-2xl p-6 shadow-md border border-green-100 hover:shadow-lg transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-800 mb-2">Instant AI Responses</h3>
            <p className="text-sm text-gray-500">Grounded Gemini answers from your support knowledge base, with human-agent handoff.</p>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-md border border-yellow-100 hover:shadow-lg transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-yellow-100 flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-800 mb-2">Human Agents</h3>
            <p className="text-sm text-gray-500">Seamless handoff to real support agents with live typing indicators and quick responses.</p>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-md border border-green-100 hover:shadow-lg transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-800 mb-2">Premium Support</h3>
            <p className="text-sm text-gray-500">Priority handling for complex issues with flexible UPI payment integration.</p>
          </div>
        </div>

        {/* How It Works */}
        <div className="mt-16">
          <h3 className="text-2xl font-bold text-gray-800 text-center mb-8">How It Works</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-500 to-yellow-400 text-white font-bold text-xl flex items-center justify-center mx-auto mb-3 shadow-md">1</div>
              <h4 className="font-semibold text-gray-800 mb-1">Start Chatting</h4>
              <p className="text-sm text-gray-500">Visitors open the widget and enter their name to begin.</p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-500 to-yellow-400 text-white font-bold text-xl flex items-center justify-center mx-auto mb-3 shadow-md">2</div>
              <h4 className="font-semibold text-gray-800 mb-1">AI Assists</h4>
              <p className="text-sm text-gray-500">Gemini uses the academy knowledge base to ground answers. Verified students can ask 15 questions each UTC day.</p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-500 to-yellow-400 text-white font-bold text-xl flex items-center justify-center mx-auto mb-3 shadow-md">3</div>
              <h4 className="font-semibold text-gray-800 mb-1">Daily Limit</h4>
              <p className="text-sm text-gray-500">The server enforces each student's daily AI question allowance.</p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-500 to-yellow-400 text-white font-bold text-xl flex items-center justify-center mx-auto mb-3 shadow-md">4</div>
              <h4 className="font-semibold text-gray-800 mb-1">Human Support</h4>
              <p className="text-sm text-gray-500">The live-agent dashboard remains available for follow-up.</p>
            </div>
          </div>
        </div>

        {/* Embed Section */}
        <div className="mt-16 p-6 bg-white rounded-2xl shadow-lg border border-green-100">
          <h3 className="text-xl font-bold text-gray-800 mb-3">Embed on Any Website</h3>
          <p className="text-gray-500 mb-4">Add this script tag before the closing <code className="bg-green-50 px-2 py-0.5 rounded text-green-700 text-sm">&lt;/body&gt;</code> tag on any page:</p>
          <div className="bg-gray-900 rounded-xl p-4 overflow-x-auto">
            <code className="text-green-400 text-sm font-mono">&lt;script src="<span className="text-yellow-400">/embed.js</span>" async&gt;&lt;/script&gt;</code>
          </div>
          <p className="text-gray-400 text-xs mt-2">The host page must provide its Supabase public config and a Firebase ID-token callback. The academy website configures these automatically.</p>
        </div>

        {/* Admin Access */}
        <div className="mt-8 p-6 bg-white rounded-2xl shadow-lg border border-green-100">
          <h3 className="text-xl font-bold text-gray-800 mb-3">Admin Access</h3>
          <p className="text-gray-500 mb-4">Agents can access the dashboard to manage live chats, configure quick responses, and adjust widget settings.</p>
          <a
            href="#/admin"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-semibold shadow-md hover:shadow-lg transition-all hover:scale-105"
          >
            Go to Admin Dashboard
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </a>
        </div>

        {/* Footer */}
        <div className="mt-16 text-center text-gray-400 text-sm">
          <p>Agent Support &middot; Gemini RAG &middot; Realtime support by Supabase</p>
        </div>
      </div>

      <ChatWidget />
    </div>
  );
}

export default App;
