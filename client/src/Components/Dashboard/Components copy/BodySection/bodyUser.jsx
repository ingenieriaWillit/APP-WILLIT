import React from "react";
import './body.css'
import './body.scss'
import Top from './Top Section/TopUser'
import Listing from './Listing Section/ListingUser'

const Body = () => {
  return (
    <div className="mainContent">
      <Top/>

      <div className="bottom flex">
        <Listing/>
      </div>
    </div>
  );
};

export default Body;
