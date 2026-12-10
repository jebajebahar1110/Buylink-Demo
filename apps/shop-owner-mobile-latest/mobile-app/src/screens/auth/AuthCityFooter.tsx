import React from 'react';
import { Image, Keyboard, useWindowDimensions } from 'react-native';

export default function AuthCityFooter() {
  const [visible, setVisible] = React.useState(false);
  const { height } = useWindowDimensions();
  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  if (visible) return null;
  return <Image source={require('../../../assets/images/buylink-splash-city.png')}
    style={{ width: '100%', height: Math.min(160, height * 0.22), flexShrink: 0 }}
    resizeMode="stretch" accessible={false} />;
}
